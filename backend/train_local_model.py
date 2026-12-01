"""Train using a verified PlantVillage archive and a frozen MobileNetV2 backbone."""

import argparse
import hashlib
import json
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from PIL import Image
import tensorflow as tf


ARCHIVE_SHA256 = "ac3432453984d02a86197987e775a5429d0d59e7cc7c35bcf5a8f50349b90ff0"
SIZE = 160
BATCH = 64


def extract_features(archive, encoder, cache):
    """Cache fixed image representations so later epochs only train the classifier."""
    if cache.is_file():
        with np.load(cache) as saved:
            return tuple(saved[k] for k in ("features", "targets", "split", "labels"))

    with ZipFile(archive) as images:
        members = sorted(
            name for name in images.namelist()
            if name.lower().endswith(".jpg") and "___" in Path(name).parent.name
        )
        labels = sorted({Path(name).parent.name for name in members})
        if len(labels) != 38 or len(members) != 54303:
            raise ValueError(f"Unexpected dataset: {len(labels)} labels, {len(members)} images")
        label_ids = {label: i for i, label in enumerate(labels)}
        features, targets, split = [], [], []
        for start in range(0, len(members), BATCH):
            pixels = []
            for name in members[start:start + BATCH]:
                raw = images.read(name)
                # Identical files always belong to the same partition.
                partition = int.from_bytes(hashlib.sha256(raw).digest()[:4], "big") % 10
                split.append(partition)
                with Image.open(BytesIO(raw)) as image:
                    pixels.append(np.asarray(image.convert("RGB").resize((SIZE, SIZE), Image.Resampling.BILINEAR)))
                targets.append(label_ids[Path(name).parent.name])
            features.append(encoder(np.stack(pixels)).numpy())
            if start % (BATCH * 50) == 0:
                print(f"Encoded {start + len(pixels)} / {len(members)} images", flush=True)
    arrays = np.concatenate(features), np.array(targets), np.array(split), np.array(labels)
    np.savez(cache, **dict(zip(("features", "targets", "split", "labels"), arrays)))
    return arrays


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    with args.archive.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != ARCHIVE_SHA256:
            raise ValueError("PlantVillage archive checksum mismatch")
    args.output.mkdir(parents=True, exist_ok=True)

    tf.keras.utils.set_random_seed(42)
    tf.config.threading.set_intra_op_parallelism_threads(6)
    tf.config.threading.set_inter_op_parallelism_threads(2)
    image = tf.keras.Input((SIZE, SIZE, 3), name="leaf")
    backbone = tf.keras.applications.MobileNetV2(
        input_shape=(SIZE, SIZE, 3), alpha=0.5, include_top=False, weights="imagenet", pooling="avg"
    )
    backbone.trainable = False
    embedding = backbone(tf.keras.layers.Rescaling(1 / 127.5, offset=-1)(image), training=False)
    encoder = tf.function(tf.keras.Model(image, embedding), reduce_retracing=True)
    x, y, split, labels = extract_features(args.archive, encoder, args.output / "features-v1.npz")

    classifier = tf.keras.Sequential([
        tf.keras.Input((x.shape[1],)),
        tf.keras.layers.Dense(256, activation="relu"),
        tf.keras.layers.Dropout(0.25),
        tf.keras.layers.Dense(len(labels), activation="softmax"),
    ])
    classifier.compile(optimizer="adam", loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    train, valid, test = split < 8, split == 8, split == 9
    classifier.fit(
        x[train], y[train], validation_data=(x[valid], y[valid]), batch_size=64,
        epochs=8, verbose=2,
        callbacks=[tf.keras.callbacks.EarlyStopping(patience=2, restore_best_weights=True)],
    )
    probabilities = classifier.predict(x[test], verbose=0)
    correct = probabilities.argmax(axis=1) == y[test]
    report = {
        "dataset": "PlantVillage", "archive_sha256": ARCHIVE_SHA256,
        "train": int(train.sum()), "validation": int(valid.sum()), "test": int(test.sum()),
        "test_accuracy": float(correct.mean()),
        "per_class_recall": {label: float(correct[y[test] == i].mean()) for i, label in enumerate(labels)},
    }
    model = tf.keras.Model(image, classifier(embedding, training=False))
    converter = tf.lite.TFLiteConverter.from_keras_model(model)
    (args.output / "model.tflite").write_bytes(converter.convert())
    (args.output / "labels.json").write_text(json.dumps(labels.tolist(), indent=2), encoding="utf-8")
    (args.output / "evaluation.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Held-out accuracy: {correct.mean():.2%} on {test.sum()} images", flush=True)


if __name__ == "__main__":
    main()
