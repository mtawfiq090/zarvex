const express = require("express");
const cors = require("cors");
const Kavenegar = require("kavenegar");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

const otpStore = new Map();
const resendStore = new Map();

app.get("/", (req, res) => {
  res.send("ZARVEX API is running");
});

app.get("/health", (req, res) => {
  res.json({ ok: true, service: "ZARVEX API" });
});

function sendKavenegarOtp(phone, code) {
  return new Promise((resolve, reject) => {
    const apiKey = process.env.KAVENEGAR_API_KEY;
    const template = process.env.KAVENEGAR_TEMPLATE;

    if (!apiKey || !template) {
      return reject(new Error("Kavenegar settings are missing"));
    }

    const api = Kavenegar.KavenegarApi({ apikey: apiKey });

    api.VerifyLookup({
      receptor: phone,
      token: String(code),
      template: template
    }, (response, status) => {
      if (status === 200) resolve(response);
      else reject(new Error("Kavenegar error: " + status));
    });
  });
}

app.post("/send-otp", async (req, res) => {
  try {
    const phone = String(req.body.phone || "").trim();

    if (!/^09\d{9}$/.test(phone)) {
      return res.status(400).json({
        ok: false,
        message: "شماره موبایل نامعتبر است."
      });
    }

    const now = Date.now();

    if (now - (resendStore.get(phone) || 0) < 60000) {
      return res.status(429).json({
        ok: false,
        message: "۶۰ ثانیه صبر کنید."
      });
    }

    const code = Math.floor(100000 + Math.random() * 900000);

    await sendKavenegarOtp(phone, code);

    otpStore.set(phone, {
      code: String(code),
      expiresAt: now + 120000,
      attempts: 0
    });

    resendStore.set(phone, now);

    res.json({ ok: true, message: "کد ارسال شد." });

  } catch (error) {
    console.error(error.message);
    res.status(500).json({
      ok: false,
      message: "ارسال کد ناموفق بود."
    });
  }
});

app.post("/verify-otp", (req, res) => {
  const phone = String(req.body.phone || "").trim();
  const code = String(req.body.code || "").trim();

  if (!/^09\d{9}$/.test(phone) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({
      ok: false,
      message: "اطلاعات نامعتبر است."
    });
  }

  const record = otpStore.get(phone);

  if (!record || Date.now() > record.expiresAt) {
    otpStore.delete(phone);
    return res.status(400).json({
      ok: false,
      message: "کد منقضی شده است."
    });
  }

  record.attempts++;

  if (record.attempts > 5) {
    otpStore.delete(phone);
    return res.status(429).json({
      ok: false,
      message: "تعداد تلاش بیش از حد مجاز است."
    });
  }

  if (record.code !== code) {
    return res.status(400).json({
      ok: false,
      message: "کد اشتباه است."
    });
  }

  otpStore.delete(phone);

  res.json({
    ok: true,
    verified: true,
    message: "شماره تأیید شد."
  });
});

app.listen(PORT, () => {
  console.log("ZARVEX API running on port " + PORT);
});
