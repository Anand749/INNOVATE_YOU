const cloudinary = require('cloudinary').v2;
const multer = require('multer');

// Configure Cloudinary
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

// Multer — memory storage (we stream the buffer to Cloudinary)
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('image/')) cb(null, true);
        else cb(new Error('Only image files are allowed'), false);
    }
});

exports.uploadMiddleware = upload.single('photo');

// ─── Upload single image to Cloudinary ────────────────────────────────────────
exports.uploadFile = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ code: 'NO_FILE', message: 'No image file provided' });
        }

        // Stream buffer to Cloudinary
        const uploadResult = await new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
                {
                    folder: 'civicpulse/complaints',
                    resource_type: 'image',
                    transformation: [
                        { quality: 'auto' },
                        { fetch_format: 'auto' }
                    ]
                },
                (error, result) => {
                    if (error) reject(error);
                    else resolve(result);
                }
            );
            stream.end(req.file.buffer);
        });

        res.json({
            url: uploadResult.secure_url,
            storageKey: uploadResult.public_id,   // Cloudinary public_id acts as our storageKey
            publicUrl: uploadResult.secure_url
        });

    } catch (err) {
        console.error('[Cloudinary Upload Error]', err.message);
        next(err);
    }
};

// ─── Upload profile / passport photo (public — no auth needed) ─────────────────
exports.uploadProfile = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ code: 'NO_FILE', message: 'No image file provided' });
        }

        const uploadResult = await new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
                {
                    folder: 'civicpulse/profiles',
                    resource_type: 'image',
                    // Square crop centred on face for passport-style photo
                    transformation: [
                        { width: 400, height: 400, crop: 'fill', gravity: 'face' },
                        { quality: 'auto' },
                        { fetch_format: 'auto' }
                    ]
                },
                (error, result) => {
                    if (error) reject(error);
                    else resolve(result);
                }
            );
            stream.end(req.file.buffer);
        });

        res.json({
            url: uploadResult.secure_url,
            storageKey: uploadResult.public_id,
            publicUrl: uploadResult.secure_url
        });

    } catch (err) {
        console.error('[Cloudinary Profile Upload Error]', err.message);
        next(err);
    }
};

// ─── Upload from base64 string ─────────────────────────────────────────────────
exports.uploadBase64 = async (req, res, next) => {
    try {
        const { image } = req.body;
        if (!image) return res.status(400).json({ code: 'NO_IMAGE', message: 'No image data provided' });

        const uploadResult = await cloudinary.uploader.upload(image, {
            folder: 'civicpulse/complaints',
            resource_type: 'image',
            transformation: [{ quality: 'auto' }, { fetch_format: 'auto' }]
        });

        res.json({
            url: uploadResult.secure_url,
            storageKey: uploadResult.public_id,
            publicUrl: uploadResult.secure_url
        });
    } catch (err) {
        console.error('[Cloudinary Base64 Error]', err.message);
        next(err);
    }
};

// ─── Delete image from Cloudinary ─────────────────────────────────────────────
exports.deleteImage = async (req, res, next) => {
    try {
        const { storageKey } = req.body; // storageKey = Cloudinary public_id
        if (!storageKey) return res.status(400).json({ code: 'BAD_REQUEST', message: 'storageKey required' });

        await cloudinary.uploader.destroy(storageKey);
        res.json({ message: 'Image deleted' });
    } catch (err) {
        next(err);
    }
};
