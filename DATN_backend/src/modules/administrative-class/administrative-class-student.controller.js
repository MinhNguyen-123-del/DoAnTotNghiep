const service = require(
    "./administrative-class-student.service"
);

const addStudent = async (req, res, next) => {
    try {
        const result = await service.addStudentToClass(
            req.params.id,
            req.body.studentId,
            req.user
        );

        res.status(200).json({
            success: true,
            message: "Them sinh vien vao lop thanh cong",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

const getStudents = async (req, res, next) => {
    try {
        const result = await service.getStudentsByClass(
            req.params.id
        );

        res.json({
            success: true,
            total: result.length,
            data: result
        });
    } catch (error) {
        next(error);
    }
};

const transferStudent = async (req, res, next) => {
    try {
        const result = await service.transferStudent(
            req.params.studentId,
            req.body.targetClassId,
            req.user
        );

        res.json({
            success: true,
            message: "Chuyen lop thanh cong",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

const removeStudent = async (req, res, next) => {
    try {
        const result = await service.removeStudentFromClass(
            req.params.id,
            req.params.studentId,
            req.user
        );

        res.json({
            success: true,
            message: "Go sinh vien khoi lop thanh cong",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

const getCourseClasses = async (req, res, next) => {
    try {
        const result =
            await service.getCourseClassesByAdministrativeClass(
                req.params.id
            );

        res.json({
            success: true,
            total: result.length,
            data: result
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    addStudent,
    getStudents,
    transferStudent,
    removeStudent,
    getCourseClasses
};
