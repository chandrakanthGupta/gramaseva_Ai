"""Train MobileNetV2 on PlantVillage with augmentation and export TFLite. See README for Colab setup."""
import argparse
import json
from pathlib import Path


def main():
    import tensorflow as tf
    import tensorflow_datasets as tfds

    parser = argparse.ArgumentParser()
    parser.add_argument("--epochs", type=int, default=8)
    parser.add_argument("--output", type=Path, default=Path(__file__).parent / "models")
    args = parser.parse_args()

    tf.keras.utils.set_random_seed(42)
    (train, valid, test), info = tfds.load(
        "plant_village",
        split=["train[:80%]", "train[80%:90%]", "train[90%:]"],
        as_supervised=True,
        with_info=True,
    )
    labels = info.features["label"].names

    def prepare(dataset, training=False):
        dataset = dataset.map(
            lambda x, y: (tf.image.resize(x, [224, 224]), y),
            num_parallel_calls=tf.data.AUTOTUNE,
        )
        if training:
            dataset = dataset.shuffle(512, seed=42)
        return dataset.batch(32).prefetch(tf.data.AUTOTUNE)

    augmentation = tf.keras.Sequential(
        [
            tf.keras.layers.RandomFlip("horizontal_and_vertical"),
            tf.keras.layers.RandomRotation(0.15),
            tf.keras.layers.RandomZoom(0.15),
            tf.keras.layers.RandomContrast(0.1),
        ],
        name="augmentation",
    )

    base = tf.keras.applications.MobileNetV2(
        input_shape=(224, 224, 3), include_top=False, weights="imagenet"
    )
    base.trainable = False

    inputs = tf.keras.Input(shape=(224, 224, 3))
    x = augmentation(inputs)
    x = tf.keras.layers.Rescaling(1 / 127.5, offset=-1)(x)
    x = base(x, training=False)
    x = tf.keras.layers.GlobalAveragePooling2D()(x)
    x = tf.keras.layers.Dropout(0.2)(x)
    outputs = tf.keras.layers.Dense(len(labels), activation="softmax")(x)

    model = tf.keras.Model(inputs, outputs)
    model.compile(
        optimizer="adam",
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    model.fit(
        prepare(train, True),
        validation_data=prepare(valid),
        epochs=args.epochs,
        callbacks=[tf.keras.callbacks.EarlyStopping(patience=2, restore_best_weights=True)],
    )
    model.evaluate(prepare(test))

    args.output.mkdir(parents=True, exist_ok=True)
    model.export(str(args.output / "saved_model"))
    converter = tf.lite.TFLiteConverter.from_saved_model(str(args.output / "saved_model"))
    blob = converter.convert()
    (args.output / "model.tflite").write_bytes(blob)
    (args.output / "labels.json").write_text(json.dumps(labels, indent=2))


if __name__ == "__main__":
    main()
