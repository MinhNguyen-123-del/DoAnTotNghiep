const Task = require("../study-plans/models/task.model");
const Notification = require("./notification.model");
const notificationService = require("./notification.service");

// Thời gian nhắc nhở trước 24 giờ
const REMINDER_HOURS = 24;

// Định dạng thời gian theo múi giờ Việt Nam
const formatDate = (date) => {
  return new Date(date).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

// Ghi nhận thời hạn đã được nhắc nhở
const markTaskAsReminded = async (task) => {
  await Task.updateOne(
    {
      _id: task._id,
      dueDate: task.dueDate,
    },
    {
      $set: {
        remindedDueDate: task.dueDate,
      },
    }
  );
};

// Tự động gửi thông báo nhắc nhở deadline
const sendDeadlineReminders = async () => {
  const now = new Date();

  const reminderTime = new Date(
    now.getTime() + REMINDER_HOURS * 60 * 60 * 1000
  );

  // Tìm công việc sắp đến hạn và chưa được nhắc
  const tasks = await Task.find({
    status: {
      $in: ["todo", "in_progress"],
    },
    dueDate: {
      $gt: now,
      $lte: reminderTime,
    },
    $expr: {
      $ne: [
        { $ifNull: ["$remindedDueDate", null] },
        "$dueDate",
      ],
    },
  })
    .populate("student", "user")
    .lean();

  // Thống kê kết quả
  const statistics = {
    totalTasks: tasks.length,
    sent: 0,
    skipped: 0,
    failed: 0,
  };

  for (const task of tasks) {
    try {
      // Xác định tài khoản sinh viên
      const userId = task.student?.user;

      if (!userId) {
        statistics.skipped++;
        continue;
      }

      // Tạo khóa chống trùng lặp
      const deduplicationKey = [
        "deadline_reminder",
        userId.toString(),
        task._id.toString(),
        new Date(task.dueDate).toISOString(),
      ].join(":");

      // Kiểm tra thông báo đã tồn tại
      const existingNotification = await Notification.exists({
        deduplicationKey,
      });

      if (existingNotification) {
        await markTaskAsReminded(task);

        statistics.skipped++;
        continue;
      }

      // Tạo thông báo nhắc nhở deadline
      const result = await notificationService.createNotification({
        recipient: userId,
        title: "Nhắc nhở deadline học tập",

        message:
          `Công việc "${task.title}" sẽ đến hạn vào ` +
          `${formatDate(task.dueDate)}. ` +
          "Bạn hãy hoàn thành công việc đúng thời hạn.",

        type: "deadline_reminder",
        source: "study_plan",
        referenceId: task._id,
        deduplicationKey,
        actionUrl: "",
      });

      // Xử lý kết quả gửi thông báo
      if (result.skipped) {
        // Kiểm tra trường hợp thông báo đã được tạo
        const alreadySent = await Notification.exists({
          deduplicationKey,
        });

        if (alreadySent) {
          await markTaskAsReminded(task);
        }

        statistics.skipped++;
        continue;
      }

      // Ghi nhận đã gửi thông báo thành công
      await markTaskAsReminded(task);

      statistics.sent++;
    } catch (error) {
      statistics.failed++;

      console.error(
        `[Deadline Reminder] Lỗi xử lý Task ${task._id}:`,
        error.message
      );
    }
  }

  return statistics;
};

module.exports = {
  sendDeadlineReminders,
};