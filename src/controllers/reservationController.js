const Reservation = require('../models/Reservation');
const Property = require('../models/Property');
const { asyncHandler } = require('../middleware/errorHandler');

// @desc    Create new reservation
// @route   POST /api/reservations
// @access  Private (Guest)
const createReservation = asyncHandler(async (req, res) => {
  const { property: propertyId, checkIn, checkOut, guests, specialRequests, communicationPreferences } = req.body;

  // Get property details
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
      message: 'Property is not available for booking'
    });
  }

  const checkInDate = new Date(checkIn);
  const checkOutDate = new Date(checkOut);
  const totalGuests = guests.adults + guests.children;

  // Validate guest capacity
  if (totalGuests > property.capacity.guests) {
    return res.status(400).json({
      success: false,
      message: `Property can accommodate maximum ${property.capacity.guests} guests`
    });
  }

  // Validate stay duration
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
  
  if (!isAvailable) {
    return res.status(400).json({
      success: false,
      message: 'Property is not available for the selected dates'
    });
  }

  // Calculate pricing
  const pricing = property.calculateTotalPrice(checkIn, checkOut, totalGuests);

  // Create reservation
  const reservationData = {
    property: propertyId,
    guest: req.user._id,
    checkIn: checkInDate,
    checkOut: checkOutDate,
    guests,
    pricing: {
      ...pricing,
      currency: property.pricing.currency
    },
    specialRequests,
    communicationPreferences: communicationPreferences || { email: true, sms: false }
  };

  const reservation = await Reservation.create(reservationData);
  
  // Populate property and guest details
  await reservation.populate([
    { path: 'property', select: 'title location images pricing host' },
    { path: 'guest', select: 'name email' }
  ]);

  res.status(201).json({
    success: true,
    message: 'Reservation created successfully',
    data: reservation
  });
});

// @desc    Get user's reservations
// @route   GET /api/reservations
// @access  Private
const getUserReservations = asyncHandler(async (req, res) => {
  const { page = 1, limit = 10, status } = req.query;
  const skip = (page - 1) * limit;

  // Build query
  let query = { guest: req.user._id };
  if (status) {
    query.status = status;
  }

  const reservations = await Reservation.find(query)
    .populate('property', 'title location images pricing host')
    .populate('guest', 'name email')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(Number(limit));

  const total = await Reservation.countDocuments(query);
  const totalPages = Math.ceil(total / limit);

  res.status(200).json({
    success: true,
    data: {
      reservations,
      pagination: {
        current: Number(page),
        total: totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
        totalReservations: reservations.length,
        totalResults: total
      }
    }
  });
});

// @desc    Get single reservation
// @route   GET /api/reservations/:id
// @access  Private
const getReservation = asyncHandler(async (req, res) => {
  const reservation = await Reservation.findById(req.params.id)
    .populate('property', 'title description location images pricing rules host')
    .populate('guest', 'name email')
    .populate('property.host', 'name email');

  if (!reservation) {
    return res.status(404).json({
      success: false,
      message: 'Reservation not found'
    });
  }

  // Check if user can access this reservation
  const isGuest = reservation.guest._id.toString() === req.user._id.toString();
  const isHost = reservation.property.host._id.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';

  if (!isGuest && !isHost && !isAdmin) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to access this reservation'
    });
  }

  res.status(200).json({
    success: true,
    data: reservation
  });
});

// @desc    Update reservation status
// @route   PATCH /api/reservations/:id/status
// @access  Private
const updateReservationStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  
  const reservation = await Reservation.findById(req.params.id)
    .populate('property', 'host')
    .populate('guest', 'name email');

  if (!reservation) {
    return res.status(404).json({
      success: false,
      message: 'Reservation not found'
    });
  }

  // Check authorization based on status change
  const isGuest = reservation.guest._id.toString() === req.user._id.toString();
  const isHost = reservation.property.host.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';

  // Define who can change what status
  const allowedTransitions = {
    'pending': {
      'confirmed': ['host', 'admin'],
      'cancelled': ['guest', 'host', 'admin']
    },
    'confirmed': {
      'cancelled': ['guest', 'host', 'admin'],
      'checked-in': ['host', 'admin']
    },
    'checked-in': {
      'checked-out': ['host', 'admin']
    },
    'checked-out': {
      'completed': ['host', 'admin']
    }
  };

  const currentStatus = reservation.status;
  const allowedRoles = allowedTransitions[currentStatus]?.[status];

  if (!allowedRoles) {
    return res.status(400).json({
      success: false,
      message: `Cannot transition from ${currentStatus} to ${status}`
    });
  }

  // Check if user has permission for this transition
  let hasPermission = false;
  if (allowedRoles.includes('guest') && isGuest) hasPermission = true;
  if (allowedRoles.includes('host') && isHost) hasPermission = true;
  if (allowedRoles.includes('admin') && isAdmin) hasPermission = true;

  if (!hasPermission) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to perform this action'
    });
  }

  try {
    await reservation.updateStatus(status, req.user._id);
    
    // Re-populate the updated reservation
    await reservation.populate([
      { path: 'property', select: 'title location host' },
      { path: 'guest', select: 'name email' }
    ]);

    res.status(200).json({
      success: true,
      message: `Reservation ${status} successfully`,
      data: reservation
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

// @desc    Cancel reservation
// @route   DELETE /api/reservations/:id
// @access  Private
const cancelReservation = asyncHandler(async (req, res) => {
  const { reason } = req.body;
  
  const reservation = await Reservation.findById(req.params.id)
    .populate('property', 'host title')
    .populate('guest', 'name email');

  if (!reservation) {
    return res.status(404).json({
      success: false,
      message: 'Reservation not found'
    });
  }

  // Check if user can cancel this reservation
  const isGuest = reservation.guest._id.toString() === req.user._id.toString();
  const isHost = reservation.property.host.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';

  if (!isGuest && !isHost && !isAdmin) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to cancel this reservation'
    });
  }

  // Check if reservation can be cancelled
  if (!reservation.canBeCancelled()) {
    return res.status(400).json({
      success: false,
      message: 'Reservation cannot be cancelled at this time'
    });
  }

  try {
    // Add cancellation reason if provided
    if (reason) {
      reservation.cancellation = {
        ...reservation.cancellation,
        reason
      };
    }

    await reservation.updateStatus('cancelled', req.user._id);

    res.status(200).json({
      success: true,
      message: 'Reservation cancelled successfully',
      data: {
        reservation,
        refund: {
          amount: reservation.cancellation.refundAmount,
          currency: reservation.pricing.currency
        }
      }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

// @desc    Get host's reservations
// @route   GET /api/reservations/host
// @access  Private (Host)
const getHostReservations = asyncHandler(async (req, res) => {
  const { page = 1, limit = 10, status, propertyId } = req.query;
  const skip = (page - 1) * limit;

  // First, get all properties owned by the host
  const hostProperties = await Property.find({ host: req.user._id }).select('_id');
  const propertyIds = hostProperties.map(p => p._id);

  if (propertyIds.length === 0) {
    return res.status(200).json({
      success: true,
      data: {
        reservations: [],
        pagination: {
          current: 1,
          total: 0,
          hasNext: false,
          hasPrev: false,
          totalReservations: 0,
          totalResults: 0
        }
      }
    });
  }

  // Build query
  let query = { property: { $in: propertyIds } };
  if (status) {
    query.status = status;
  }
  if (propertyId) {
    query.property = propertyId;
  }

  const reservations = await Reservation.find(query)
    .populate('property', 'title location images')
    .populate('guest', 'name email')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(Number(limit));

  const total = await Reservation.countDocuments(query);
  const totalPages = Math.ceil(total / limit);

  res.status(200).json({
    success: true,
    data: {
      reservations,
      pagination: {
        current: Number(page),
        total: totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
        totalReservations: reservations.length,
        totalResults: total
      }
    }
  });
});

// @desc    Get reservation statistics
// @route   GET /api/reservations/stats
// @access  Private
const getReservationStats = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const isHost = req.user.role === 'host' || req.user.role === 'admin';

  let matchQuery = {};
  
  if (isHost) {
    // Get host's properties
    const hostProperties = await Property.find({ host: userId }).select('_id');
    const propertyIds = hostProperties.map(p => p._id);
    matchQuery = { property: { $in: propertyIds } };
  } else {
    // Guest's reservations
    matchQuery = { guest: userId };
  }

  const stats = await Reservation.aggregate([
    { $match: matchQuery },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        totalRevenue: { $sum: '$pricing.total' }
      }
    }
  ]);

  const totalReservations = await Reservation.countDocuments(matchQuery);
  
  // Get upcoming reservations
  const upcoming = await Reservation.countDocuments({
    ...matchQuery,
    status: 'confirmed',
    checkIn: { $gte: new Date() }
  });

  // Get current stays (checked-in)
  const current = await Reservation.countDocuments({
    ...matchQuery,
    status: 'checked-in'
  });

  res.status(200).json({
    success: true,
    data: {
      total: totalReservations,
      upcoming,
      current,
      byStatus: stats,
      userRole: req.user.role
    }
  });
});

module.exports = {
  createReservation,
  getUserReservations,
  getReservation,
  updateReservationStatus,
  cancelReservation,
  getHostReservations,
  getReservationStats
};

