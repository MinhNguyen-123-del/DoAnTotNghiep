const Notification = require("./notification.model");

const {
  sendDeadlineReminders,
  sendOverdueReminders,
} = require("./deadline-reminder.service");

// Chu kỳ kiểm tra: 5 phút
const CHECK_INTERVAL = 5 * 60 * 1000;

// Quản lý trạng thái Scheduler
let scheduler = null;
let isRunning = false;

// Thực hiện kiểm tra deadline
const runDeadlineReminderJob = async () => {
  // Ngăn hai lần xử lý chạy đồng thời
  if (isRunning) {
    return;
  }

  isRunning = true;

  try {
    const statistics = await sendDeadlineReminders();
    const overdue = await sendOverdueReminders();

    console.log(
      "[Deadline Reminder] Kết quả kiểm tra:",
      { ...statistics, overdue }
    );
  } catch (error) {
    console.error(
      "[Deadline Reminder] Lỗi:",
      error.message
    );
  } finally {
    isRunning = false;
  }
};

// Khởi động Scheduler
const startNotificationScheduler = async () => {
  // Ngăn khởi động Scheduler nhiều lần
  if (scheduler) {
    return;
  }

  // Đảm bảo index chống trùng lặp được tạo
  await Notification.createIndexes();

  if (scheduler) {
    return;
  }

  console.log("-----------------------------------");
  console.log("NOTIFICATION SCHEDULER STARTED");
  console.log("Check interval: 5 minutes");
  console.log("Deadline reminder: 24 hours");
  console.log("-----------------------------------");

  // Tự động kiểm tra mỗi 5 phút
  scheduler = setInterval(
    runDeadlineReminderJob,
    CHECK_INTERVAL
  );

  // Không quét ngay khi khởi động để tránh tạo hàng loạt từ dữ liệu cũ.
};

// Dừng Scheduler
const stopNotificationScheduler = () => {
  if (scheduler) {
    clearInterval(scheduler);
    scheduler = null;

    console.log("NOTIFICATION SCHEDULER STOPPED");
  }
};

module.exports = {
  startNotificationScheduler,
  stopNotificationScheduler,
  runDeadlineReminderJob,
};
