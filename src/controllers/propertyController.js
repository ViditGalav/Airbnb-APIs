const Property = require('../models/Property');
const { asyncHandler } = require('../middleware/errorHandler');

// @desc    Get all properties with search, filter, and pagination
// @route   GET /api/properties
// @access  Public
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

// @desc    Get single property by ID
// @route   GET /api/properties/:id
// @access  Public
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

// @desc    Check property availability
// @route   POST /api/properties/:id/availability
// @access  Public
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

// @desc    Calculate pricing for property
// @route   POST /api/properties/:id/pricing
// @access  Public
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

module.exports = {
  getProperties,
  getProperty,
  checkAvailability,
  calculatePricing,
  createProperty,
  updateProperty,
  deleteProperty,
  getPropertiesByHost
};

