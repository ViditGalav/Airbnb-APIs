const mongoose = require('mongoose');

const propertySchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Property title is required'],
    trim: true,
    maxlength: [100, 'Title cannot exceed 100 characters']
  },
  description: {
    type: String,
    required: [true, 'Property description is required'],
    maxlength: [2000, 'Description cannot exceed 2000 characters']
  },
  type: {
    type: String,
    required: [true, 'Property type is required'],
    enum: ['apartment', 'house', 'villa', 'cabin', 'farm-stay', 'townhouse', 'loft', 'other']
  },
  location: {
    address: {
      type: String,
      required: [true, 'Address is required']
    },
    city: {
      type: String,
      required: [true, 'City is required']
    },
    state: {
      type: String,
      required: [true, 'State is required']
    },
    country: {
      type: String,
      required: [true, 'Country is required']
    },
    coordinates: {
      latitude: Number,
      longitude: Number
    }
  },
  capacity: {
    guests: {
      type: Number,
      required: [true, 'Guest capacity is required'],
      min: [1, 'Must accommodate at least 1 guest'],
      max: [20, 'Cannot accommodate more than 20 guests']
    },
    bedrooms: {
      type: Number,
      required: [true, 'Number of bedrooms is required'],
      min: [0, 'Bedrooms cannot be negative']
    },
    beds: {
      type: Number,
      required: [true, 'Number of beds is required'],
      min: [1, 'Must have at least 1 bed']
    },
    bathrooms: {
      type: Number,
      required: [true, 'Number of bathrooms is required'],
      min: [0.5, 'Must have at least 0.5 bathroom']
    }
  },
  pricing: {
    basePrice: {
      type: Number,
      required: [true, 'Base price is required'],
      min: [1, 'Price must be at least $1']
    },
    currency: {
      type: String,
      default: 'USD',
      enum: ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD']
    },
    cleaningFee: {
      type: Number,
      default: 0,
      min: [0, 'Cleaning fee cannot be negative']
    },
    serviceFee: {
      type: Number,
      default: 0,
      min: [0, 'Service fee cannot be negative']
    }
  },
  images: [{
    url: {
      type: String,
      required: true
    },
    caption: String,
    isPrimary: {
      type: Boolean,
      default: false
    }
  }],
  amenities: [{
    name: {
      type: String,
      required: true
    },
    category: {
      type: String,
      enum: ['basic', 'features', 'location', 'safety']
    }
  }],
  rules: {
    checkIn: {
      type: String,
      default: '15:00'
    },
    checkOut: {
      type: String,
      default: '11:00'
    },
    minStay: {
      type: Number,
      default: 1,
      min: [1, 'Minimum stay must be at least 1 night']
    },
    maxStay: {
      type: Number,
      default: 365
    },
    instantBook: {
      type: Boolean,
      default: false
    }
  },
  host: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  status: {
    type: String,
    enum: ['active', 'inactive', 'suspended'],
    default: 'active'
  },
  rating: {
    average: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },
    count: {
      type: Number,
      default: 0
    }
  },
  isGuestFavorite: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for efficient querying
propertySchema.index({ 'location.city': 1, 'location.country': 1 });
propertySchema.index({ 'capacity.guests': 1 });
propertySchema.index({ 'pricing.basePrice': 1 });
propertySchema.index({ status: 1 });
propertySchema.index({ createdAt: -1 });
propertySchema.index({ 'rating.average': -1 });

// Compound indexes for search functionality
propertySchema.index({ 
  'location.city': 'text', 
  'location.state': 'text', 
  'location.country': 'text',
  title: 'text',
  description: 'text'
});

// Virtual for reservations
propertySchema.virtual('reservations', {
  ref: 'Reservation',
  localField: '_id',
  foreignField: 'property'
});

// Method to check availability for given dates
propertySchema.methods.isAvailable = async function(checkIn, checkOut) {
  const Reservation = mongoose.model('Reservation');
  
  const conflictingReservations = await Reservation.find({
    property: this._id,
    status: { $in: ['confirmed', 'checked-in'] },
    $or: [
      {
        checkIn: { $lte: checkIn },
        checkOut: { $gt: checkIn }
      },
      {
        checkIn: { $lt: checkOut },
        checkOut: { $gte: checkOut }
      },
      {
        checkIn: { $gte: checkIn },
        checkOut: { $lte: checkOut }
      }
    ]
  });

  return conflictingReservations.length === 0;
};

// Method to calculate total price for a stay
propertySchema.methods.calculateTotalPrice = function(checkIn, checkOut, guests = 1) {
  const nights = Math.ceil((new Date(checkOut) - new Date(checkIn)) / (1000 * 60 * 60 * 24));
  const baseTotal = this.pricing.basePrice * nights;
  const cleaningFee = this.pricing.cleaningFee;
  const serviceFee = Math.round(baseTotal * 0.14); // 14% service fee
  
  return {
    basePrice: this.pricing.basePrice,
    nights,
    baseTotal,
    cleaningFee,
    serviceFee,
    total: baseTotal + cleaningFee + serviceFee
  };
};

module.exports = mongoose.model('Property', propertySchema);

