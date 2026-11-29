const mongoose = require("mongoose");

const CourseClass = require("../models/course-class.model");
const CourseSession = require("../models/course-session.model");
const CourseEnrollment = require("../models/course-enrollment.model");
const Classroom = require("../models/classroom.model");

const { getShiftTime } = require("./schedule.config");

// =====================================================
// 1. HAM HO TRO
// =====================================================

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const validateId = (id, name) => {
    if (!mongoose.isValidObjectId(id)) {
        throw createError(`${name} khong hop le`);
    }
};

const getCourseClass = async (courseClassId) => {
    validateId(courseClassId, "CourseClass ID");

    const courseClass = await CourseClass.findById(courseClassId);

    if (!courseClass) {
        throw createError("Khong tim thay lop hoc phan", 404);
    }

    return courseClass;
};

const ensureAccess = (courseClass, requester) => {
    if (requester.role === "admin") return;

    if (
        requester.role !== "instructor" ||
        !courseClass.instructor ||
        String(courseClass.instructor) !== String(requester.userId)
    ) {
        throw createError(
            "Ban khong co quyen quan ly lich hoc nay",
            403
        );
    }
};

// Quy uoc ngay hoc la YYYY-MM-DD theo gio Viet Nam.
// Luu 00:00 UTC de tranh sai ngay khi truy van.
const parseSessionDate = (value) => {
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        throw createError(
            "Ngay hoc phai theo dinh dang YYYY-MM-DD"
        );
    }

    const date = new Date(`${value}T00:00:00.000Z`);

    if (
        Number.isNaN(date.getTime()) ||
        date.toISOString().slice(0, 10) !== value
    ) {
        throw createError("Ngay hoc khong hop le");
    }

    return date;
};

const getDayRange = (date) => {
    const start = new Date(date);
    start.setUTCHours(0, 0, 0, 0);

    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);

    return { start, end };
};

const hasTimeOverlap = (
    startA,
    endA,
    startB,
    endB
) => {
    return startA < endB && endA > startB;
};

const validateShift = (shift) => {
    if (
        !Number.isInteger(shift) ||
        ![1, 2, 3, 4].includes(shift)
    ) {
        throw createError(
            "Ca hoc phai la so nguyen tu 1 den 4"
        );
    }

    return getShiftTime(shift);
};

// =====================================================
// 2. KIEM TRA PHONG HOC
// =====================================================

const validateClassroom = async (
    classroomId,
    courseClassId
) => {
    if (!classroomId) {
        return null;
    }

    validateId(classroomId, "Classroom ID");

    const classroom = await Classroom.findById(classroomId);

    if (!classroom) {
        throw createError("Khong tim thay phong hoc", 404);
    }

    if (classroom.status !== "available") {
        throw createError(
            "Phong hoc khong san sang su dung",
            422
        );
    }

    const studentCount =
        await CourseEnrollment.countDocuments({
            courseClass: courseClassId,
            status: "enrolled"
        });

    if (studentCount > classroom.capacity) {
        throw createError(
            `Phong chi co ${classroom.capacity} cho, lop co ${studentCount} sinh vien`,
            422
        );
    }

    return classroom;
};

// =====================================================
// 3. KIEM TRA TRUNG LICH
// =====================================================

const checkScheduleConflict = async ({
    courseClass,
    classroomId,
    sessionDate,
    startTime,
    endTime,
    excludeSessionId = null
}) => {
    const { start, end } = getDayRange(sessionDate);

    const filter = {
        sessionDate: {
            $gte: start,
            $lt: end
        },
        status: { $ne: "cancelled" }
    };

    if (excludeSessionId) {
        filter._id = { $ne: excludeSessionId };
    }

    const sessions = await CourseSession.find(filter)
        .populate("courseClass", "instructor classCode")
        .lean();

    for (const session of sessions) {
        // Du lieu cu chua co gio hoc can duoc
        // bo sung truoc khi kiem tra xung dot.
        if (!session.startTime || !session.endTime) {
            throw createError(
                "Ton tai buoi hoc cu chua co gio hoc. Can cap nhat du lieu truoc khi xep lich",
                409
            );
        }

        const overlap = hasTimeOverlap(
            startTime,
            endTime,
            session.startTime,
            session.endTime
        );

        if (!overlap) continue;

        // Trung phong
        if (
            classroomId &&
            session.classroom &&
            String(session.classroom) === String(classroomId)
        ) {
            throw createError(
                "Phong hoc da co lop su dung trong khung gio nay",
                409
            );
        }

        // Trung lich cung lop
        if (
            String(session.courseClass?._id) ===
            String(courseClass._id)
        ) {
            throw createError(
                "Lop hoc phan da co buoi hoc trong khung gio nay",
                409
            );
        }

        // Trung lich giang vien
        if (
            courseClass.instructor &&
            session.courseClass?.instructor &&
            String(session.courseClass.instructor) ===
                String(courseClass.instructor)
        ) {
            throw createError(
                "Giang vien da co lich day trong khung gio nay",
                409
            );
        }
    }
};

// =====================================================
// 4. TAO LICH HOC
// =====================================================

const createSchedule = async (
    courseClassId,
    data,
    requester
) => {
    const courseClass = await getCourseClass(courseClassId);

    ensureAccess(courseClass, requester);

    if (
        ["completed", "cancelled"].includes(
            courseClass.status
        )
    ) {
        throw createError(
            "Khong the tao lich cho lop da ket thuc hoac bi huy",
            422
        );
    }

    if (!data || typeof data !== "object") {
        throw createError("Du lieu lich hoc khong hop le");
    }

    const sessionNumber = Number(data.sessionNumber);

    if (
        !Number.isInteger(sessionNumber) ||
        sessionNumber < 1 ||
        sessionNumber > courseClass.totalSessions
    ) {
        throw createError(
            "So thu tu buoi hoc khong hop le",
            422
        );
    }

    const shift = Number(data.shift);
    const shiftConfig = validateShift(shift);

    const sessionDate = parseSessionDate(
        data.sessionDate
    );

    const classroom = await validateClassroom(
        data.classroom,
        courseClassId
    );

    await checkScheduleConflict({
        courseClass,
        classroomId: classroom?._id,
        sessionDate,
        startTime: shiftConfig.startTime,
        endTime: shiftConfig.endTime
    });

    try {
        return await CourseSession.create({
            courseClass: courseClassId,
            classroom: classroom?._id || null,
            sessionNumber,
            sessionDate,
            shift,
            startTime: shiftConfig.startTime,
            endTime: shiftConfig.endTime,
            note: data.note || "",
            status: "scheduled",
            attendanceSyncStatus: "not_required"
        });
    } catch (error) {
        if (error.code === 11000) {
            throw createError(
                "Buoi hoc nay da ton tai",
                409
            );
        }

        throw error;
    }
};

// =====================================================
// 5. XEM LICH HOC CUA LOP
// =====================================================

const getSchedules = async (
    courseClassId,
    requester
) => {
    const courseClass = await getCourseClass(courseClassId);

    ensureAccess(courseClass, requester);

    return CourseSession.find({
        courseClass: courseClassId
    })
        .populate(
            "classroom",
            "roomCode building capacity status"
        )
        .sort({
            sessionDate: 1,
            startTime: 1
        })
        .lean();
};

// =====================================================
// 6. CAP NHAT LICH HOC
// =====================================================

const updateSchedule = async (
    courseSessionId,
    data,
    requester
) => {
    validateId(courseSessionId, "CourseSession ID");

    const session = await CourseSession.findById(
        courseSessionId
    );

    if (!session) {
        throw createError("Khong tim thay buoi hoc", 404);
    }

    const courseClass = await getCourseClass(
        session.courseClass
    );

    ensureAccess(courseClass, requester);

    if (
        ["completed", "cancelled"].includes(
            courseClass.status
        )
    ) {
        throw createError(
            "Lop hoc phan da ket thuc hoac bi huy",
            422
        );
    }

    if (session.status !== "scheduled") {
        throw createError(
            "Chi duoc sua buoi hoc chua diem danh",
            422
        );
    }

    if (!data || typeof data !== "object") {
        throw createError("Du lieu cap nhat khong hop le");
    }

    const newDate = data.sessionDate !== undefined
        ? parseSessionDate(data.sessionDate)
        : session.sessionDate;

    const newShift = data.shift !== undefined
        ? Number(data.shift)
        : session.shift;

    const shiftConfig = validateShift(newShift);

    const newClassroomId =
        data.classroom !== undefined
            ? data.classroom
            : session.classroom;

    const classroom = await validateClassroom(
        newClassroomId,
        courseClass._id
    );

    await checkScheduleConflict({
        courseClass,
        classroomId: classroom?._id,
        sessionDate: newDate,
        startTime: shiftConfig.startTime,
        endTime: shiftConfig.endTime,
        excludeSessionId: session._id
    });

    session.sessionDate = newDate;
    session.shift = newShift;
    session.startTime = shiftConfig.startTime;
    session.endTime = shiftConfig.endTime;
    session.classroom = classroom?._id || null;

    if (data.note !== undefined) {
        if (typeof data.note !== "string") {
            throw createError("Ghi chu khong hop le");
        }

        session.note = data.note;
    }

    await session.save();

    return session;
};

// =====================================================
// 7. HUY BUOI HOC
// =====================================================

const cancelSchedule = async (
    courseSessionId,
    requester
) => {
    validateId(courseSessionId, "CourseSession ID");

    const session = await CourseSession.findById(
        courseSessionId
    );

    if (!session) {
        throw createError("Khong tim thay buoi hoc", 404);
    }

    const courseClass = await getCourseClass(
        session.courseClass
    );

    ensureAccess(courseClass, requester);

    if (
        ["completed", "cancelled"].includes(
            courseClass.status
        )
    ) {
        throw createError(
            "Khong the huy buoi hoc cua lop da ket thuc",
            422
        );
    }

    if (session.status !== "scheduled") {
        throw createError(
            "Chi duoc huy buoi hoc chua diem danh",
            422
        );
    }

    session.status = "cancelled";

    await session.save();

    return session;
};

module.exports = {
    createSchedule,
    getSchedules,
    updateSchedule,
    cancelSchedule
};