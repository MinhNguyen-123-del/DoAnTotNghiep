const app = require("./app");
const connectDB = require("./config/database");
const ENV = require("./config/environment");
const http = require("http");
const attachPrivateChat = require("./modules/students/private-chat.socket");
const { syncStatuses } = require("./modules/academic/semester-admin.service");

// Import bộ lập lịch thông báo tự động
const {
    startNotificationScheduler,
} = require("./modules/notifications/notification.scheduler");

// Hàm khởi động toàn bộ Backend
const startServer = async () => {
    try {
        // Kết nối MongoDB trước khi mở cổng Server
        await connectDB();
        await syncStatuses();
        setInterval(() => { void syncStatuses().catch(error => console.error("Không thể đồng bộ trạng thái học kỳ:", error.message)); }, 60 * 1000).unref();

        // Khởi động bộ lập lịch thông báo tự động
        await startNotificationScheduler();

        // Khởi động Express Server
        const server = http.createServer(app);
        attachPrivateChat(server);
        server.listen(ENV.PORT, () => {
            console.log("-----------------------------------");
            console.log("DATN BACKEND STARTED SUCCESSFULLY");
            console.log(`Server: http://localhost:${ENV.PORT}`);
            console.log(`Environment: ${ENV.NODE_ENV}`);
            console.log("-----------------------------------");
        });
    } catch (error) {
        // Dừng khởi động nếu xảy ra lỗi
        console.error("Cannot start server:", error.message);
        process.exit(1);
    }
};

// Thực hiện khởi động Backend
startServer();
