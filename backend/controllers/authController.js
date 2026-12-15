import User from "../models/User.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import logger from "../config/logger.js";

const Login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      res.status(400);
      throw new Error("Email and Password must be valid strings");
    }

    const safeEmail = email.trim();
    const safePassword = password;

    const user = await User.findOne({ email: safeEmail }).select('+password');

    if (!user) {
      res.status(401);
      throw new Error("Invalid email or password");
    }

    const passwordMatch = await bcrypt.compare(safePassword, user.password);

    if (!passwordMatch) {
      res.status(401);
      throw new Error("Invalid email or password");
    }

    const token = jwt.sign(
      { id: user._id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    logger.info(`User logged in: ${user.email}`);

    return res.status(200).json({
      status: "success",
      message: "Login Successfully",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
      },
      token,
    });
  } catch (error) {
    next(error);
  }
};

const Signup = async (req, res, next) => {
  try {
    const { name, email, phone, password } = req.body;

    if (typeof name !== 'string' || typeof email !== 'string' || typeof phone !== 'string' || typeof password !== 'string') {
      res.status(400);
      throw new Error("Name, Email, Phone, and Password must be valid strings");
    }

    const safeName = name.trim();
    const safeEmail = email.trim();
    const safePhone = phone.trim();
    const safePassword = password;

    if (!safeName || !safeEmail || !safePhone || !safePassword) {
      res.status(400);
      throw new Error("All fields are required");
    }

    const nameRegex = /^[a-zA-Z\s]+$/;
    if (!nameRegex.test(safeName)) {
      res.status(400);
      throw new Error("Name should only contain letters and spaces");
    }

    const phoneRegex = /^03[0-9]{9}$/;
    if (!phoneRegex.test(safePhone)) {
      res.status(400);
      throw new Error("Please enter a valid 11-digit phone number starting with 03");
    }

    if (safePassword.length < 8) {
      res.status(400);
      throw new Error("Password must be at least 8 characters long");
    }

    if (Buffer.byteLength(safePassword, 'utf8') > 72) {
      res.status(400);
      throw new Error("Password cannot be longer than 72 bytes");
    }

    
    const user = await User.findOne({ email: safeEmail });

    if (user) {
      res.status(400);
      throw new Error("User already exists");
    }

    const passwordHashed = await bcrypt.hash(safePassword, 10);

    const newUser = await User.create({
      name: safeName,
      email: safeEmail,
      phone: safePhone,
      password: passwordHashed,
    });

    logger.info(`New user registered: ${newUser.email}`);

    return res.status(201).json({
      status: "success",
      message: "User Registered Successfully!",
      user: {
        id: newUser._id,
        name: newUser.name,
        email: newUser.email,
        phone: newUser.phone,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      res.status(400);
      return next(new Error("User already exists"));
    }
    
    next(error); 
  }
};

export default {
  Login,
  Signup,
};