import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import { extractUser } from "@app/shared";

import partnerRoutes from "./routes/partner.routes";
import { uploadsDir } from "./config/multer";
dotenv.config();

if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

const app = express();

app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(uploadsDir));

app.use(extractUser)

app.get("/health", (_, res) => {
    res.status(200).json({
        success: true,
        message: "Partner service running"
    });
});

/*
|--------------------------------------------------------------------------
| Partner Routes
|--------------------------------------------------------------------------
*/

app.use(partnerRoutes);

const PORT = process.env.PORT || 3400;

app.listen(PORT, () => {
    console.log(`[INFO] Partner service started on port ${PORT}`);
});