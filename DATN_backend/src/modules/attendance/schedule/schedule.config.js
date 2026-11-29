const SHIFT_CONFIG = {
    1: {
        name: "Ca 1",
        startTime: "07:00",
        endTime: "10:30"
    },

    2: {
        name: "Ca 2",
        startTime: "10:00",
        endTime: "13:30"
    },

    3: {
        name: "Ca 3",
        startTime: "13:00",
        endTime: "16:30"
    },

    4: {
        name: "Ca 4",
        startTime: "15:45",
        endTime: "19:15"
    }
};

const getShiftTime = (shift) => {
    const config = SHIFT_CONFIG[shift];

    if (!config) {
        const error = new Error(
            "Ca hoc khong hop le. Chi chap nhan ca 1, 2, 3, 4"
        );

        error.statusCode = 400;
        throw error;
    }

    return config;
};

module.exports = {
    SHIFT_CONFIG,
    getShiftTime
};