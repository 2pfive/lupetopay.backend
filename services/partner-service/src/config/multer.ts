import multer from "multer";
import path from "path";

export const uploadsDir = path.join(__dirname, "../../uploads");

const storage = multer.diskStorage({

    destination: (_req, _file, cb) => {
        cb(null, uploadsDir);
    },

    filename: (_req, file, cb) => {

        const uniqueName =
            Date.now() + path.extname(file.originalname);

        cb(null, uniqueName);
    }
});

export const upload = multer({
    storage,
    limits: {
        fileSize: 10 * 1024 * 1024,
        files: 20
    }
});