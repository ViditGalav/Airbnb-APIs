const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    maxlength: [50, 'Name cannot exceed 50 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },
  phoneNumber: {
    countryCode: {
      type: String,
      default: '+1',
      trim: true
    },
    number: {
      type: String,
      trim: true,
      validate: {
        validator: function(v) {
          return !v || /^\+?[\d\s\-\(\)]{7,15}$/.test(v);
        },
        message: 'Please enter a valid phone number'
      }
    },
    isVerified: {
      type: Boolean,
      default: false
    },
    verificationCode: {
      type: String,
      select: false
    },
    verificationExpires: {
      type: Date,
      select: false
    }
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters'],
    select: false
  },
  role: {
    type: String,
    enum: ['guest', 'host', 'admin'],
    default: 'guest'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  wishlist: [{
    property: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Property'
    },
    addedAt: {
      type: Date,
      default: Date.now
    }
  }],
  lastLogin: Date,
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for performance
userSchema.index({ email: 1 });
userSchema.index({ createdAt: -1 });

// Virtual for user's reservations
userSchema.virtual('reservations', {
  ref: 'Reservation',
  localField: '_id',
  foreignField: 'guest'
});

// Hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  try {
    const rounds = parseInt(process.env.BCRYPT_ROUNDS) || 12;
    this.password = await bcrypt.hash(this.password, rounds);
    next();
  } catch (error) {
    next(error);
  }
});

// Compare password method
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Add property to wishlist
userSchema.methods.addToWishlist = async function(propertyId) {
  // Check if property is already in wishlist
  const existingItem = this.wishlist.find(item => 
    item.property.toString() === propertyId.toString()
  );
  
  if (existingItem) {
    return false; // Already in wishlist
  }
  
  this.wishlist.push({ property: propertyId });
  await this.save();
  return true;
};

// Remove property from wishlist
userSchema.methods.removeFromWishlist = async function(propertyId) {
  const initialLength = this.wishlist.length;
  this.wishlist = this.wishlist.filter(item => 
    item.property.toString() !== propertyId.toString()
  );
  
  if (this.wishlist.length === initialLength) {
    return false; // Not found in wishlist
  }
  
  await this.save();
  return true;
};

// Check if property is in wishlist
userSchema.methods.isInWishlist = function(propertyId) {
  return this.wishlist.some(item => 
    item.property.toString() === propertyId.toString()
  );
};

// Update last login
userSchema.methods.updateLastLogin = function() {
  this.lastLogin = new Date();
  return this.save({ validateBeforeSave: false });
};

// Remove sensitive data from JSON output
userSchema.methods.toJSON = function() {
  const user = this.toObject();
  delete user.password;
  delete user.__v;
  return user;
};

module.exports = mongoose.model('User', userSchema);

