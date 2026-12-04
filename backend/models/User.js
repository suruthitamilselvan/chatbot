const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    preferences: {
      botName: {
        type: String,
        trim: true,
        maxlength: 40,
        default: 'Koogu',
      },
      theme: {
        type: String,
        enum: ['light', 'dark'],
        default: 'light',
      },
      defaultCategory: {
        type: String,
        enum: ['general', 'casual', 'professional', 'creative'],
        default: 'general',
      },
      customInstructions: {
        type: String,
        trim: true,
        maxlength: 1000,
        default: '',
      },
      language: {
        type: String,
        trim: true,
        maxlength: 30,
        default: 'auto',
      },
      autoSpeak: {
        type: Boolean,
        default: false,
      },
      webhookUrl: {
        type: String,
        trim: true,
        maxlength: 500,
        default: '',
      },
    },
    lastActiveAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

userSchema.index({ lastActiveAt: -1 });

userSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    role: this.role,
    preferences: this.preferences,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
