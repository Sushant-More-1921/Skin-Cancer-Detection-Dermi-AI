from flask import Flask, request, jsonify
from flask_cors import CORS
import numpy as np
from PIL import Image
import io, os, base64, json

app = Flask(__name__)
CORS(app)

# ── Paths ────────────────────────────────────────────────────
BASE_DIR        = os.path.dirname(__file__)
SAVED_MODEL_DIR = os.path.join(BASE_DIR, 'model', 'saved_model')
CLASS_NAMES_FILE= os.path.join(BASE_DIR, 'model', 'class_names.json')
IMG_SIZE        = (224, 224)

# ── Load class names ─────────────────────────────────────────
with open(CLASS_NAMES_FILE, 'r') as f:
    CLASS_NAMES = json.load(f)
print('Classes:', CLASS_NAMES)

# ── Load model (SavedModel format — works with any TF version)
import tensorflow as tf
print('Loading model...')
loaded   = tf.saved_model.load(SAVED_MODEL_DIR)
infer_fn = loaded.signatures['serving_default']
INPUT_KEY  = list(infer_fn.structured_input_signature[1].keys())[0]
OUTPUT_KEY = list(infer_fn.structured_outputs.keys())[0]
print(f'Model loaded! Input key: {INPUT_KEY} | Output key: {OUTPUT_KEY}')

# ── Class info ───────────────────────────────────────────────
CLASS_INFO = {
    "Actinic keratoses":    {"description": "A rough, scaly patch caused by years of sun exposure. Can develop into skin cancer if untreated.", "risk": "Medium",    "color": "#f59e0b"},
    "Basal cell carcinoma": {"description": "The most common type of skin cancer. Rarely spreads but needs treatment.",                         "risk": "High",      "color": "#ef4444"},
    "Benign keratosis":     {"description": "A non-cancerous skin growth. Very common and harmless.",                                            "risk": "Low",       "color": "#22c55e"},
    "Dermatofibroma":       {"description": "A common benign skin growth. Usually harmless and no treatment needed.",                            "risk": "Low",       "color": "#22c55e"},
    "Melanocytic nevi":     {"description": "Common moles. Usually benign but monitor for changes in size, shape or color.",                     "risk": "Low",       "color": "#22c55e"},
    "Melanoma":             {"description": "The most serious type of skin cancer. Early detection is critical for survival.",                   "risk": "Very High", "color": "#dc2626"},
    "Vascular lesions":     {"description": "Abnormalities of blood vessels in the skin. Usually benign.",                                      "risk": "Low",       "color": "#22c55e"},
}

def preprocess_image(image_bytes):
    img       = Image.open(io.BytesIO(image_bytes)).convert('RGB')
    img       = img.resize(IMG_SIZE)
    img_array = np.array(img, dtype=np.float32)
    # EfficientNet preprocessing — same as training
    img_array = img_array / 255.0
    mean = np.array([0.485, 0.456, 0.406])
    std  = np.array([0.229, 0.224, 0.225])
    img_array = (img_array - mean) / std
    return np.expand_dims(img_array, axis=0).astype(np.float32)

@app.route('/health', methods=['GET'])
def health():
    return jsonify({"status": "ok", "classes": CLASS_NAMES})

@app.route('/predict', methods=['POST'])
def predict():
    if 'image' not in request.files:
        return jsonify({"error": "No image file provided"}), 400

    file = request.files['image']
    if file.filename == '':
        return jsonify({"error": "No file selected"}), 400

    allowed = {'png', 'jpg', 'jpeg', 'bmp', 'webp'}
    ext = file.filename.rsplit('.', 1)[-1].lower()
    if ext not in allowed:
        return jsonify({"error": f"File type .{ext} not supported. Use JPG or PNG."}), 400

    try:
        image_bytes = file.read()
        img_tensor  = tf.constant(preprocess_image(image_bytes))

        # Run inference
        output      = infer_fn(**{INPUT_KEY: img_tensor})
        predictions = output[OUTPUT_KEY].numpy()[0]

        pred_idx   = int(np.argmax(predictions))
        pred_class = CLASS_NAMES[pred_idx]
        confidence = float(predictions[pred_idx]) * 100

        all_probs = sorted([
            {
                "class":       CLASS_NAMES[i],
                "probability": round(float(predictions[i]) * 100, 2),
                "risk":        CLASS_INFO.get(CLASS_NAMES[i], {}).get("risk", "Unknown"),
                "color":       CLASS_INFO.get(CLASS_NAMES[i], {}).get("color", "#888888")
            }
            for i in range(len(CLASS_NAMES))
        ], key=lambda x: x["probability"], reverse=True)

        img_b64  = base64.b64encode(image_bytes).decode('utf-8')
        img_mime = f"image/{'jpeg' if ext == 'jpg' else ext}"

        return jsonify({
            "prediction":        pred_class,
            "confidence":        round(confidence, 2),
            "risk_level":        CLASS_INFO.get(pred_class, {}).get("risk", "Unknown"),
            "risk_color":        CLASS_INFO.get(pred_class, {}).get("color", "#888"),
            "description":       CLASS_INFO.get(pred_class, {}).get("description", ""),
            "all_probabilities": all_probs,
            "image_data":        f"data:{img_mime};base64,{img_b64}"
        })

    except Exception as e:
        import traceback
        return jsonify({"error": str(e), "trace": traceback.format_exc()}), 500


if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
