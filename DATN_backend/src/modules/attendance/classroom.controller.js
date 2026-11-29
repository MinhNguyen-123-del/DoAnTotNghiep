const classroomService = require("./classroom.service");

const createClassroom = async (req, res, next) => {
    try {
        const classroom = await classroomService.createClassroom(
            req.body
        );

        return res.status(201).json({
            success: true,
            message: "Tao phong hoc thanh cong",
            data: classroom
        });
    } catch (error) {
        next(error);
    }
};

const getClassrooms = async (req, res, next) => {
    try {
        const classrooms = await classroomService.getClassrooms(
            req.query
        );

        return res.status(200).json({
            success: true,
            total: classrooms.length,
            data: classrooms
        });
    } catch (error) {
        next(error);
    }
};

const getClassroomById = async (req, res, next) => {
    try {
        const classroom = await classroomService.getClassroomById(
            req.params.classroomId
        );

        return res.status(200).json({
            success: true,
            data: classroom
        });
    } catch (error) {
        next(error);
    }
};

const updateClassroom = async (req, res, next) => {
    try {
        const classroom = await classroomService.updateClassroom(
            req.params.classroomId,
            req.body
        );

        return res.status(200).json({
            success: true,
            message: "Cap nhat phong hoc thanh cong",
            data: classroom
        });
    } catch (error) {
        next(error);
    }
};

const deactivateClassroom = async (req, res, next) => {
    try {
        const classroom =
            await classroomService.deactivateClassroom(
                req.params.classroomId
            );

        return res.status(200).json({
            success: true,
            message: "Da ngung su dung phong hoc",
            data: classroom
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    createClassroom,
    getClassrooms,
    getClassroomById,
    updateClassroom,
    deactivateClassroom
};