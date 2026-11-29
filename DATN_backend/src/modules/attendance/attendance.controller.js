const attendanceService = require("./attendance.service");

// =====================================================
// 1. LOP HOC PHAN
// =====================================================

const createCourseClass = async (req, res, next) => {
    try {
        const courseClass = await attendanceService.createCourseClass(
            req.body
        );

        return res.status(201).json({
            success: true,
            data: courseClass
        });
    } catch (error) {
        next(error);
    }
};

const getCourseClasses = async (req, res, next) => {
    try {
        const classes = await attendanceService.getCourseClasses(req.user);

        return res.status(200).json({
            success: true,
            data: classes
        });
    } catch (error) {
        next(error);
    }
};

// =====================================================
// 2. GHI DANH VA BUOI HOC
// =====================================================

const enrollStudents = async (req, res, next) => {
    try {
        const enrollments = await attendanceService.enrollStudents(
            req.params.courseClassId,
            req.body.studentIds
        );

        return res.status(200).json({
            success: true,
            data: enrollments
        });
    } catch (error) {
        next(error);
    }
};

const createCourseSession = async (req, res, next) => {
    try {
        const session = await attendanceService.createCourseSession(
            req.params.courseClassId,
            req.body,
            req.user
        );

        return res.status(201).json({
            success: true,
            data: session
        });
    } catch (error) {
        next(error);
    }
};

// =====================================================
// 3. DIEM DANH VA TRA CUU
// =====================================================

const saveAttendanceRecords = async (req, res, next) => {
    try {
        const summaries = await attendanceService.saveAttendanceRecords(
            req.params.courseSessionId,
            req.body.records,
            req.user
        );

        return res.status(200).json({
            success: true,
            data: summaries
        });
    } catch (error) {
        next(error);
    }
};

const getCourseClassSummary = async (req, res, next) => {
    try {
        const summary = await attendanceService.getCourseClassSummary(
            req.params.courseClassId,
            req.user
        );

        return res.status(200).json({
            success: true,
            data: summary
        });
    } catch (error) {
        next(error);
    }
};

const getStudentAttendance = async (req, res, next) => {
    try {
        const attendance = await attendanceService.getStudentAttendance(
            req.params.studentId,
            req.user
        );

        return res.status(200).json({
            success: true,
            data: attendance
        });
    } catch (error) {
        next(error);
    }
};
const enrollAdministrativeClassStudents = async (
    req,
    res,
    next
) => {
    try {
        const result =
            await attendanceService.enrollAdministrativeClassStudents(
                req.params.courseClassId
            );

        return res.status(200).json({
            success: true,
            message: "Ghi danh sinh vien theo lop hanh chinh thanh cong",
            data: result
        });
    } catch (error) {
        next(error);
    }
};
module.exports = {
    createCourseClass,
    getCourseClasses,
    enrollStudents,
    enrollAdministrativeClassStudents,
    createCourseSession,
    saveAttendanceRecords,
    getCourseClassSummary,
    getStudentAttendance
};