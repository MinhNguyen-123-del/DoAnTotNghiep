require("dotenv").config();
const mongoose = require("mongoose");
const fs = require("fs");

async function exportSchema() {
    try {
        const uri = process.env.MONGO_URI ||
                    process.env.MONGODB_URI ||
                    process.env.MONGO_URL;

        if (!uri) {
            throw new Error("Không tìm thấy URI MongoDB trong .env");
        }

        await mongoose.connect(uri);

        const db = mongoose.connection.db;
        const collections = await db.listCollections().toArray();
        const result = [];

        for (const collection of collections) {
            const doc = await db.collection(collection.name).findOne();

            result.push({
                collection: collection.name,
                fields: doc ? Object.keys(doc) : []
            });
        }

        fs.writeFileSync(
            "mongodb_schema.json",
            JSON.stringify(result, null, 2),
            "utf8"
        );

        console.log("Database:", db.databaseName);
        console.log("Tổng số Collection:", result.length);
        console.log("Xuất file thành công!");
    } catch (error) {
        console.error(error.message);
    } finally {
        await mongoose.disconnect();
    }
}

exportSchema();