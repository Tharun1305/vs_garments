import rateLimit from "express-rate-limit";
export const aiRateLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: "Too many AI requests. Please wait a minute and try again.",
        errorTa: "அதிக அளவு கோரிக்கைகள் அனுப்பப்பட்டுள்ளன. ஒரு நிமிடம் கழித்து மீண்டும் முயற்சிக்கவும்.",
    },
});
export const providerTestRateLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: "Too many provider test requests. Please wait a minute.",
        errorTa: "கருவி சோதனை கோரிக்கைகள் அதிகம். சற்று பொறுத்து முயற்சிக்கவும்.",
    },
});
export const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: "Too many login attempts. Please try again later.",
        errorTa: "பலமுறை உள்நுழைய முயற்சிக்கப்பட்டது. பின்னர் முயற்சிக்கவும்.",
    },
});
