const mongoose = require('mongoose');

const reservationSchema = new mongoose.Schema({
  property: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Property',
    required: [true, 'Property is required']
  },
  guest: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Guest is required']
  },
  checkIn: {
    type: Date,
    required: [true, 'Check-in date is required'],
    validate: {
      validator: function(value) {
        return value >= new Date().setHours(0, 0, 0, 0);
      },
      message: 'Check-in date must be today or in the future'
    }
  },
  checkOut: {
    type: Date,
    required: [true, 'Check-out date is required'],
    validate: {
      validator: function(value) {
        return value > this.checkIn;
      },
      message: 'Check-out date must be after check-in date'
    }
  },
  guests: {
    adults: {
      type: Number,
      required: [true, 'Number of adults is required'],
      min: [1, 'Must have at least 1 adult'],
      max: [20, 'Cannot exceed 20 adults']
    },
    children: {
      type: Number,
      default: 0,
      min: [0, 'Children count cannot be negative'],
      max: [10, 'Cannot exceed 10 children']
    },
    infants: {
      type: Number,
      default: 0,
      min: [0, 'Infants count cannot be negative'],
      max: [5, 'Cannot exceed 5 infants']
    }
  },
  pricing: {
    basePrice: {
      type: Number,
      required: true
    },
    nights: {
      type: Number,
      required: true
    },
    baseTotal: {
      type: Number,
      required: true
    },
    cleaningFee: {
      type: Number,
      default: 0
    },
    serviceFee: {
      type: Number,
      default: 0
    },
    taxes: {
      type: Number,
      default: 0
    },
    total: {
      type: Number,
      required: true
    },
    currency: {
      type: String,
      default: 'USD'
    }
  },
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'cancelled', 'checked-in', 'checked-out', 'completed'],
    default: 'pending'
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'paid', 'refunded', 'failed'],
    default: 'pending'
  },
  paymentIntent: {
    id: String,
    amount: Number,
    currency: String,
    clientSecret: String,
    status: {
      type: String,
      enum: ['requires_payment_method', 'requires_confirmation', 'requires_action', 'processing', 'requires_capture', 'canceled', 'succeeded'],
      default: 'requires_payment_method'
    },
    created: Date,
    metadata: {
      reservationId: String,
      propertyId: String,
      guestId: String,
      propertyTitle: String
    }
  },
  paymentDetails: {
    transactionId: String,
    paymentMethod: String,
    paidAt: Date,
    receiptUrl: String,
    failedAt: Date,
    failureReason: String
  },
  specialRequests: {
    type: String,
    maxlength: [500, 'Special requests cannot exceed 500 characters']
  },
  cancellation: {
    cancelledAt: Date,
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    reason: String,
    refundAmount: Number
  },
  confirmationCode: {
    type: String,
    unique: true,
    sparse: true
  },
  communicationPreferences: {
    email: {
      type: Boolean,
      default: true
    },
    sms: {
      type: Boolean,
      default: false
    }
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for efficient querying
reservationSchema.index({ property: 1, checkIn: 1, checkOut: 1 });
reservationSchema.index({ guest: 1, createdAt: -1 });
reservationSchema.index({ status: 1 });
reservationSchema.index({ checkIn: 1, checkOut: 1 });
reservationSchema.index({ confirmationCode: 1 });

// Compound index for conflict detection
reservationSchema.index({ 
  property: 1, 
  status: 1, 
  checkIn: 1, 
  checkOut: 1 
});

// Virtual for total guests
reservationSchema.virtual('totalGuests').get(function() {
  return this.guests.adults + this.guests.children;
});

// Virtual for duration in nights
reservationSchema.virtual('nights').get(function() {
  if (this.checkIn && this.checkOut) {
    return Math.ceil((this.checkOut - this.checkIn) / (1000 * 60 * 60 * 24));
  }
  return 0;
});

// Pre-save middleware to generate confirmation code
reservationSchema.pre('save', function(next) {
  if (this.isNew && !this.confirmationCode) {
    this.confirmationCode = generateConfirmationCode();
  }
  this.updatedAt = new Date();
  next();
});

// Method to check if reservation can be cancelled
reservationSchema.methods.canBeCancelled = function() {
  const now = new Date();
  const checkInDate = new Date(this.checkIn);
  const hoursUntilCheckIn = (checkInDate - now) / (1000 * 60 * 60);
  
  // Allow cancellation for pending reservations (not yet confirmed)
  // or confirmed reservations with more than 24 hours notice
  return (this.status === 'pending') || 
         (this.status === 'confirmed' && hoursUntilCheckIn > 24);
};

// Method to calculate refund amount
reservationSchema.methods.calculateRefund = function() {
  if (!this.canBeCancelled()) {
    return 0;
  }
  
  const now = new Date();
  const checkInDate = new Date(this.checkIn);
  const daysUntilCheckIn = (checkInDate - now) / (1000 * 60 * 60 * 24);
  
  // Simple refund policy: 
  // - 7+ days: 100% refund minus service fee
  // - 1-7 days: 50% refund
  // - < 1 day: No refund
  if (daysUntilCheckIn >= 7) {
    return this.pricing.total - this.pricing.serviceFee;
  } else if (daysUntilCheckIn >= 1) {
    return Math.round(this.pricing.baseTotal * 0.5);
  }
  return 0;
};

// Method to update status with validation
reservationSchema.methods.updateStatus = function(newStatus, userId = null) {
  const validTransitions = {
    'pending': ['confirmed', 'cancelled'],
    'confirmed': ['cancelled', 'checked-in'],
    'checked-in': ['checked-out'],
    'checked-out': ['completed'],
    'cancelled': [], // Cannot transition from cancelled
    'completed': [] // Cannot transition from completed
  };

  if (!validTransitions[this.status].includes(newStatus)) {
    throw new Error(`Cannot transition from ${this.status} to ${newStatus}`);
  }

  this.status = newStatus;
  
  if (newStatus === 'cancelled' && userId) {
    this.cancellation = {
      cancelledAt: new Date(),
      cancelledBy: userId,
      refundAmount: this.calculateRefund()
    };
  }

  return this.save();
};

// Helper function to generate confirmation code
function generateConfirmationCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < 8; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

module.exports = mongoose.model('Reservation', reservationSchema);

