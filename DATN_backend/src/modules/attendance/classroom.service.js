const mongoose = require("mongoose");

const Classroom = require("./models/classroom.model");
const CourseSession = require("./models/course-session.model");

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const validateId = (id) => {
    if (!mongoose.isValidObjectId(id)) {
        throw createError("ID phong hoc khong hop le");
    }
};

const validateRoomData = (data, isUpdate = false) => {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw createError("Du lieu phong hoc khong hop le");
    }

    if (
        data.roomCode !== undefined &&
        (
            typeof data.roomCode !== "string" ||
            !data.roomCode.trim()
        )
    ) {
        throw createError("Ma phong hoc khong hop le");
    }

    if (
        data.building !== undefined &&
        (
            typeof data.building !== "string" ||
            !data.building.trim()
        )
    ) {
        throw createError("Toa nha khong hop le");
    }

    if (
        !isUpdate &&
        (!data.roomCode || !data.building)
    ) {
        throw createError("Ma phong va toa nha la bat buoc");
    }

    if (
        data.capacity !== undefined &&
        (
            !Number.isInteger(data.capacity) ||
            data.capacity < 1
        )
    ) {
        throw createError("Suc chua phai la so nguyen duong");
    }

    if (!isUpdate && data.capacity === undefined) {
        throw createError("Suc chua la bat buoc");
    }

    if (
        data.status !== undefined &&
        !["available", "maintenance", "inactive"].includes(
            data.status
        )
    ) {
        throw createError("Trang thai phong hoc khong hop le");
    }

    if (
        data.note !== undefined &&
        typeof data.note !== "string"
    ) {
        throw createError("Ghi chu phai la chuoi");
    }
};

// =====================================================
// TAO PHONG HOC
// =====================================================

const createClassroom = async (data) => {
    validateRoomData(data);

    try {
        return await Classroom.create({
            roomCode: data.roomCode.trim().toUpperCase(),
            building: data.building.trim(),
            capacity: data.capacity,
            status: data.status || "available",
            note: data.note || ""
        });
    } catch (error) {
        if (error.code === 11000) {
            throw createError(
                "Ma phong hoc da ton tai",
                409
            );
        }

        throw error;
    }
};

// =====================================================
// XEM DANH SACH PHONG HOC
// =====================================================

const getClassrooms = async (filters = {}) => {
    const query = {};

    if (filters.status) {
        if (
            !["available", "maintenance", "inactive"].includes(
                filters.status
            )
        ) {
            throw createError("Trang thai loc khong hop le");
        }

        query.status = filters.status;
    }

    if (filters.building) {
        query.building = filters.building;
    }

    return Classroom.find(query)
        .sort({ building: 1, roomCode: 1 })
        .lean();
};

// =====================================================
// XEM CHI TIET PHONG HOC
// =====================================================

const getClassroomById = async (classroomId) => {
    validateId(classroomId);

    const classroom = await Classroom.findById(classroomId).lean();

    if (!classroom) {
        throw createError("Khong tim thay phong hoc", 404);
    }

    return classroom;
};

// =====================================================
// CAP NHAT PHONG HOC
// =====================================================

const updateClassroom = async (classroomId, data) => {
    validateId(classroomId);
    validateRoomData(data, true);

    const allowedFields = [
        "roomCode",
        "building",
        "capacity",
        "status",
        "note"
    ];

    const updateData = {};

    for (const field of allowedFields) {
        if (data[field] !== undefined) {
            updateData[field] = data[field];
        }
    }

    if (Object.keys(updateData).length === 0) {
        throw createError("Khong co du lieu can cap nhat");
    }

    if (updateData.roomCode) {
        updateData.roomCode =
            updateData.roomCode.trim().toUpperCase();
    }

    if (updateData.building) {
        updateData.building = updateData.building.trim();
    }

    try {
        const classroom = await Classroom.findByIdAndUpdate(
            classroomId,
            { $set: updateData },
            {
                new: true,
                runValidators: true
            }
        );

        if (!classroom) {
            throw createError("Khong tim thay phong hoc", 404);
        }

        return classroom;
    } catch (error) {
        if (error.code === 11000) {
            throw createError(
                "Ma phong hoc da ton tai",
                409
            );
        }

        throw error;
    }
};

// =====================================================
// NGUNG SU DUNG PHONG HOC
// =====================================================

const deactivateClassroom = async (classroomId) => {
    validateId(classroomId);

    const classroom = await Classroom.findById(classroomId);

    if (!classroom) {
        throw createError("Khong tim thay phong hoc", 404);
    }

    if (classroom.status === "inactive") {
        throw createError(
            "Phong hoc da ngung su dung",
            422
        );
    }

    // Khong ngung su dung neu con buoi hoc
    // chua hoan thanh duoc phan vao phong.
    const futureSessions = await CourseSession.countDocuments({
        classroom: classroomId,
        status: "scheduled"
    });

    if (futureSessions > 0) {
        throw createError(
            "Phong hoc con buoi hoc chua hoan thanh. Hay chuyen phong truoc",
            422
        );
    }

    classroom.status = "inactive";

    await classroom.save();

    return classroom;
};

module.exports = {
    createClassroom,
    getClassrooms,
    getClassroomById,
    updateClassroom,
    deactivateClassroom
};