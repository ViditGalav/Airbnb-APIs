const Property = require('../models/Property');
const { asyncHandler } = require('../middleware/errorHandler');

// Get properties with search and filters
const getProperties = asyncHandler(async (req, res) => {
  const {
    location,
    checkIn,
    checkOut,
    guests = 1,
    minPrice,
    maxPrice,
    propertyType,
    page = 1,
    limit = 20,
    sortBy = 'created',
    sortOrder = 'desc'
  } = req.query;

  // Build query object
  let query = { status: 'active' };

  // Location search (text search across multiple fields)
  if (location) {
    query.$text = { $search: location };
  }

  // Price range filter
  if (minPrice || maxPrice) {
    query['pricing.basePrice'] = {};
    if (minPrice) query['pricing.basePrice'].$gte = Number(minPrice);
    if (maxPrice) query['pricing.basePrice'].$lte = Number(maxPrice);
  }

  // Property type filter
  if (propertyType) {
    query.type = propertyType;
  }

  // Guest capacity filter
  query['capacity.guests'] = { $gte: Number(guests) };

  // Build sort object
  let sortOptions = {};
  switch (sortBy) {
    case 'price':
      sortOptions['pricing.basePrice'] = sortOrder === 'asc' ? 1 : -1;
      break;
    case 'rating':
      sortOptions['rating.average'] = sortOrder === 'asc' ? 1 : -1;
      break;
    case 'created':
      sortOptions.createdAt = sortOrder === 'asc' ? 1 : -1;
      break;
    default:
      sortOptions.createdAt = -1;
  }

  // If text search is used, include score in sort
  if (location) {
    sortOptions.score = { $meta: 'textScore' };
  }

  // Calculate pagination
  const skip = (page - 1) * limit;

  // Execute query with population
  const properties = await Property.find(query)
    .populate('host', 'name')
    .select('-__v')
    .sort(sortOptions)
    .skip(skip)
    .limit(Number(limit))
    .lean();

  // Get total count for pagination
  const total = await Property.countDocuments(query);

  // If dates are provided, filter out unavailable properties
  let availableProperties = properties;
  if (checkIn && checkOut) {
    const availabilityPromises = properties.map(async (property) => {
      const propertyDoc = new Property(property);
      const isAvailable = await propertyDoc.isAvailable(new Date(checkIn), new Date(checkOut));
      return isAvailable ? property : null;
    });

    const results = await Promise.all(availabilityPromises);
    availableProperties = results.filter(property => property !== null);
  }

  // Calculate pagination info
  const totalPages = Math.ceil(total / limit);
  const hasNextPage = page < totalPages;
  const hasPrevPage = page > 1;

  res.status(200).json({
    success: true,
    data: {
      properties: availableProperties,
      pagination: {
        current: Number(page),
        total: totalPages,
        hasNext: hasNextPage,
        hasPrev: hasPrevPage,
        totalProperties: availableProperties.length,
        totalResults: total
      },
      filters: {
        location,
        checkIn,
        checkOut,
        guests: Number(guests),
        minPrice,
        maxPrice,
        propertyType,
        sortBy,
        sortOrder
      }
    }
  });
});

// Get single property
const getProperty = asyncHandler(async (req, res) => {
  const property = await Property.findById(req.params.id)
    .populate('host', 'name createdAt')
    .select('-__v');

  if (!property) {
    return res.status(404).json({
      success: false,
      message: 'Property not found'
    });
  }

  if (property.status !== 'active') {
    return res.status(404).json({
      success: false,
      message: 'Property is not available'
    });
  }

  res.status(200).json({
    success: true,
    data: property
  });
});

// Check property availability
const checkAvailability = asyncHandler(async (req, res) => {
  const { checkIn, checkOut, guests = 1 } = req.body;
  
  const property = await Property.findById(req.params.id);

  if (!property) {
    return res.status(404).json({
      success: false,
      message: 'Property not found'
    });
  }

  if (property.status !== 'active') {
    return res.status(400).json({
      success: false,
      message: 'Property is not available for booking'
    });
  }

  // Check guest capacity
  if (guests > property.capacity.guests) {
    return res.status(400).json({
      success: false,
      message: `Property can accommodate maximum ${property.capacity.guests} guests`
    });
  }

  // Check minimum stay requirement
  const checkInDate = new Date(checkIn);
  const checkOutDate = new Date(checkOut);
  const nights = Math.ceil((checkOutDate - checkInDate) / (1000 * 60 * 60 * 24));

  if (nights < property.rules.minStay) {
    return res.status(400).json({
      success: false,
      message: `Minimum stay is ${property.rules.minStay} night(s)`
    });
  }

  if (nights > property.rules.maxStay) {
    return res.status(400).json({
      success: false,
      message: `Maximum stay is ${property.rules.maxStay} night(s)`
    });
  }

  // Check availability
  const isAvailable = await property.isAvailable(checkInDate, checkOutDate);

  res.status(200).json({
    success: true,
    data: {
      available: isAvailable,
      checkIn: checkInDate,
      checkOut: checkOutDate,
      nights,
      guests,
      property: {
        id: property._id,
        title: property.title,
        maxGuests: property.capacity.guests,
        minStay: property.rules.minStay,
        maxStay: property.rules.maxStay
      }
    }
  });
});

// Calculate pricing
const calculatePricing = asyncHandler(async (req, res) => {
  const { checkIn, checkOut, guests = 1 } = req.body;
  
  const property = await Property.findById(req.params.id);

  if (!property) {
    return res.status(404).json({
      success: false,
      message: 'Property not found'
    });
  }

  const pricing = property.calculateTotalPrice(checkIn, checkOut, guests);

  res.status(200).json({
    success: true,
    data: {
      pricing,
      property: {
        id: property._id,
        title: property.title,
        currency: property.pricing.currency
      },
      dates: {
        checkIn: new Date(checkIn),
        checkOut: new Date(checkOut),
        nights: pricing.nights
      },
      guests
    }
  });
});

// @desc    Create new property (Host only)
// @route   POST /api/properties
// @access  Private (Host/Admin)
const createProperty = asyncHandler(async (req, res) => {
  const propertyData = {
    ...req.body,
    host: req.user._id
  };

  const property = await Property.create(propertyData);
  await property.populate('host', 'name');

  res.status(201).json({
    success: true,
    message: 'Property created successfully',
    data: property
  });
});

// @desc    Update property (Host only)
// @route   PUT /api/properties/:id
// @access  Private (Host/Admin)
const updateProperty = asyncHandler(async (req, res) => {
  let property = await Property.findById(req.params.id);

  if (!property) {
    return res.status(404).json({
      success: false,
      message: 'Property not found'
    });
  }

  // Check ownership or admin role
  if (property.host.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to update this property'
    });
  }

  property = await Property.findByIdAndUpdate(
    req.params.id,
    req.body,
    {
      new: true,
      runValidators: true
    }
  ).populate('host', 'name');

  res.status(200).json({
    success: true,
    message: 'Property updated successfully',
    data: property
  });
});

// @desc    Delete property (Host only)
// @route   DELETE /api/properties/:id
// @access  Private (Host/Admin)
const deleteProperty = asyncHandler(async (req, res) => {
  const property = await Property.findById(req.params.id);

  if (!property) {
    return res.status(404).json({
      success: false,
      message: 'Property not found'
    });
  }

  // Check ownership or admin role
  if (property.host.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to delete this property'
    });
  }

  // Soft delete by changing status
  property.status = 'inactive';
  await property.save();

  res.status(200).json({
    success: true,
    message: 'Property deleted successfully'
  });
});

// @desc    Get properties by host
// @route   GET /api/properties/host/:hostId
// @access  Public
const getPropertiesByHost = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const skip = (page - 1) * limit;

  const properties = await Property.find({
    host: req.params.hostId,
    status: 'active'
  })
    .populate('host', 'name')
    .select('-__v')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(Number(limit));

  const total = await Property.countDocuments({
    host: req.params.hostId,
    status: 'active'
  });

  const totalPages = Math.ceil(total / limit);

  res.status(200).json({
    success: true,
    data: {
      properties,
      pagination: {
        current: Number(page),
        total: totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
        totalProperties: properties.length,
        totalResults: total
      }
    }
  });
});

// @desc    Get property availability calendar
// @route   GET /api/properties/:id/calendar
// @access  Public
const getPropertyCalendar = asyncHandler(async (req, res) => {
  const { month, year } = req.query;
  
  // Validate month and year
  const currentDate = new Date();
  const requestedMonth = month ? parseInt(month) : currentDate.getMonth() + 1;
  const requestedYear = year ? parseInt(year) : currentDate.getFullYear();
  
  if (requestedMonth < 1 || requestedMonth > 12) {
    return res.status(400).json({
      success: false,
      message: 'Invalid month. Must be between 1 and 12.'
    });
  }
  
  if (requestedYear < currentDate.getFullYear()) {
    return res.status(400).json({
      success: false,
      message: 'Cannot view calendar for past years.'
    });
  }

  // Find the property
  const property = await Property.findById(req.params.id);
  if (!property) {
    return res.status(404).json({
      success: false,
      message: 'Property not found'
    });
  }

  if (property.status !== 'active') {
    return res.status(404).json({
      success: false,
      message: 'Property is not available'
    });
  }

  // Calculate start and end of the month
  const startOfMonth = new Date(requestedYear, requestedMonth - 1, 1);
  const endOfMonth = new Date(requestedYear, requestedMonth, 0);
  
  // Get all reservations for this property in the requested month
  const Reservation = require('../models/Reservation');
  const reservations = await Reservation.find({
    property: property._id,
    status: { $in: ['confirmed', 'checked-in', 'checked-out'] },
    $or: [
      {
        checkIn: { $lte: endOfMonth },
        checkOut: { $gte: startOfMonth }
      }
    ]
  }).select('checkIn checkOut status');

  // Generate calendar data
  const calendar = [];
  const daysInMonth = endOfMonth.getDate();
  
  for (let day = 1; day <= daysInMonth; day++) {
    const currentDate = new Date(requestedYear, requestedMonth - 1, day);
    const isToday = currentDate.toDateString() === new Date().toDateString();
    const isPast = currentDate < new Date().setHours(0, 0, 0, 0);
    
    // Check if this date is booked
    const isBooked = reservations.some(reservation => {
      const checkIn = new Date(reservation.checkIn);
      const checkOut = new Date(reservation.checkOut);
      return currentDate >= checkIn && currentDate < checkOut;
    });

    // Check if this date is available for booking
    const isAvailable = !isPast && !isBooked;

    calendar.push({
      date: currentDate.toISOString().split('T')[0],
      day: day,
      isToday,
      isPast,
      isBooked,
      isAvailable,
      dayOfWeek: currentDate.getDay() // 0 = Sunday, 1 = Monday, etc.
    });
  }

  // Get property availability rules
  const availabilityRules = {
    minStay: property.rules?.minStay || 1,
    maxStay: property.rules?.maxStay || 30,
    instantBook: property.rules?.instantBook || false,
    checkInTime: property.rules?.checkIn || '15:00',
    checkOutTime: property.rules?.checkOut || '11:00'
  };

  res.status(200).json({
    success: true,
    data: {
      property: {
        id: property._id,
        title: property.title,
        type: property.type
      },
      calendar: {
        month: requestedMonth,
        year: requestedYear,
        days: calendar,
        totalDays: daysInMonth
      },
      availabilityRules,
      summary: {
        availableDays: calendar.filter(day => day.isAvailable).length,
        bookedDays: calendar.filter(day => day.isBooked).length,
        pastDays: calendar.filter(day => day.isPast).length
      }
    }
  });
});

// @desc    Add property to user's wishlist
// @route   POST /api/properties/:id/save
// @access  Private
const addToWishlist = asyncHandler(async (req, res) => {
  const propertyId = req.params.id;
  
  // Check if property exists
  const property = await Property.findById(propertyId);
  if (!property) {
    return res.status(404).json({
      success: false,
      message: 'Property not found'
    });
  }

  if (property.status !== 'active') {
    return res.status(400).json({
      success: false,
      message: 'Property is not available'
    });
  }

  // Add to wishlist
  const added = await req.user.addToWishlist(propertyId);
  
  if (!added) {
    return res.status(400).json({
      success: false,
      message: 'Property is already in your wishlist'
    });
  }

  res.status(200).json({
    success: true,
    message: 'Property added to wishlist successfully',
    data: {
      propertyId,
      addedAt: new Date()
    }
  });
});

// @desc    Remove property from user's wishlist
// @route   DELETE /api/properties/:id/save
// @access  Private
const removeFromWishlist = asyncHandler(async (req, res) => {
  const propertyId = req.params.id;
  
  // Check if property exists
  const property = await Property.findById(propertyId);
  if (!property) {
    return res.status(404).json({
      success: false,
      message: 'Property not found'
    });
  }

  // Remove from wishlist
  const removed = await req.user.removeFromWishlist(propertyId);
  
  if (!removed) {
    return res.status(400).json({
      success: false,
      message: 'Property is not in your wishlist'
    });
  }

  res.status(200).json({
    success: true,
    message: 'Property removed from wishlist successfully',
    data: {
      propertyId
    }
  });
});

// @desc    Get user's saved properties (wishlist)
// @route   GET /api/properties/saved
// @access  Private
const getSavedProperties = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const skip = (page - 1) * limit;

  try {
    // Get user with populated wishlist
    const user = await req.user.populate({
      path: 'wishlist.property',
      select: 'title description type location images pricing rating status host',
      match: { status: 'active' }
    });

    // Filter out properties that are no longer active
    const activeWishlistItems = user.wishlist.filter(item => item.property);
    
    // Apply pagination
    const paginatedItems = activeWishlistItems.slice(skip, skip + parseInt(limit));
    
    // Populate host information for each property
    const populatedItems = await Promise.all(
      paginatedItems.map(async (item) => {
        try {
          // Validate the property ID format
          if (!item.property._id || !/^[0-9a-fA-F]{24}$/.test(item.property._id.toString())) {
            console.error('Invalid property ID format:', item.property._id);
            return null;
          }

          const populatedProperty = await Property.findById(item.property._id)
            .populate('host', 'name');
          
          if (!populatedProperty) {
            console.error('Property not found:', item.property._id);
            return null; // Skip if property doesn't exist
          }
          
          return {
            ...item.toObject(),
            property: populatedProperty
          };
        } catch (error) {
          console.error('Error populating property:', error);
          return null; // Skip if there's an error
        }
      })
    );

    // Filter out null items
    const validItems = populatedItems.filter(item => item !== null);

    const total = activeWishlistItems.length;
    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      success: true,
      data: {
        properties: validItems,
        pagination: {
          current: Number(page),
          total: totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1,
          totalProperties: validItems.length,
          totalResults: total
        }
      }
    });
  } catch (error) {
    console.error('Error in getSavedProperties:', error);
    res.status(500).json({
      success: false,
      message: 'Error retrieving saved properties'
    });
  }
});

// @desc    Check if property is in user's wishlist
// @route   GET /api/properties/:id/saved
// @access  Private
const checkWishlistStatus = asyncHandler(async (req, res) => {
  const propertyId = req.params.id;
  
  // Check if property exists
  const property = await Property.findById(propertyId);
  if (!property) {
    return res.status(404).json({
      success: false,
      message: 'Property not found'
    });
  }

  // Check if property is in wishlist
  const isInWishlist = req.user.isInWishlist(propertyId);

  res.status(200).json({
    success: true,
    data: {
      propertyId,
      isSaved: isInWishlist
    }
  });
});

module.exports = {
  getProperties,
  getProperty,
  checkAvailability,
  calculatePricing,
  createProperty,
  updateProperty,
  deleteProperty,
  getPropertiesByHost,
  getPropertyCalendar,
  addToWishlist,
  removeFromWishlist,
  getSavedProperties,
  checkWishlistStatus
};

