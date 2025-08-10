const Reservation = require('../models/Reservation');
const Property = require('../models/Property');
const { asyncHandler } = require('../middleware/errorHandler');

// @desc    Create payment intent for reservation
// @route   POST /api/payments/create-intent
// @access  Private
const createPaymentIntent = asyncHandler(async (req, res) => {
  const { reservationId } = req.body;

  // Find the reservation
  const reservation = await Reservation.findById(reservationId)
    .populate('property', 'title host pricing')
    .populate('guest', 'name email');

  if (!reservation) {
    return res.status(404).json({
      success: false,
      message: 'Reservation not found'
    });
  }

  // Check if user owns this reservation
  if (reservation.guest._id.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to pay for this reservation'
    });
  }

  // Check if reservation is in pending status
  if (reservation.status !== 'pending') {
    return res.status(400).json({
      success: false,
      message: 'Reservation is not in pending status'
    });
  }

  // Check if payment is already completed
  if (reservation.paymentStatus === 'paid') {
    return res.status(400).json({
      success: false,
      message: 'Payment already completed for this reservation'
    });
  }

  // Generate payment intent data
  const paymentIntent = {
    id: `pi_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    amount: Math.round(reservation.pricing.total * 100), // Convert to cents
    currency: reservation.pricing.currency.toLowerCase(),
    reservationId: reservation._id,
    clientSecret: `pi_${Date.now()}_secret_${Math.random().toString(36).substr(2, 9)}`,
    status: 'requires_payment_method',
    created: new Date(),
    metadata: {
      reservationId: reservation._id.toString(),
      propertyId: reservation.property._id.toString(),
      guestId: reservation.guest._id.toString(),
      propertyTitle: reservation.property.title
    }
  };

  // Store payment intent in reservation (simplified approach)
  reservation.paymentIntent = paymentIntent;
  await reservation.save();

  res.status(200).json({
    success: true,
    message: 'Payment intent created successfully',
    data: {
      paymentIntent: {
        id: paymentIntent.id,
        amount: paymentIntent.amount,
        currency: paymentIntent.currency,
        clientSecret: paymentIntent.clientSecret,
        status: paymentIntent.status
      },
      reservation: {
        id: reservation._id,
        totalAmount: reservation.pricing.total,
        currency: reservation.pricing.currency,
        propertyTitle: reservation.property.title
      }
    }
  });
});

// @desc    Confirm payment for reservation
// @route   POST /api/payments/confirm
// @access  Private
const confirmPayment = asyncHandler(async (req, res) => {
  const { paymentIntentId, paymentMethodId } = req.body;

  // Find reservation by payment intent ID
  const reservation = await Reservation.findOne({
    'paymentIntent.id': paymentIntentId
  }).populate('property', 'title host')
    .populate('guest', 'name email');

  if (!reservation) {
    return res.status(404).json({
      success: false,
      message: 'Payment intent not found'
    });
  }

  // Check if user owns this reservation
  if (reservation.guest._id.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to confirm this payment'
    });
  }

  // Check if payment is already completed
  if (reservation.paymentStatus === 'paid') {
    return res.status(400).json({
      success: false,
      message: 'Payment already completed'
    });
  }

  // Simulate payment processing
  // In a real implementation, this would integrate with Stripe, PayPal, etc.
  const paymentResult = {
    id: `ch_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    amount: reservation.paymentIntent.amount,
    currency: reservation.paymentIntent.currency,
    status: 'succeeded',
    paymentMethod: paymentMethodId || 'card',
    created: new Date(),
    receiptUrl: `https://receipt.example.com/${Date.now()}`
  };

  // Update reservation with payment details
  reservation.paymentStatus = 'paid';
  reservation.status = 'confirmed';
  reservation.paymentDetails = {
    transactionId: paymentResult.id,
    paymentMethod: paymentResult.paymentMethod,
    paidAt: paymentResult.created,
    receiptUrl: paymentResult.receiptUrl
  };
  reservation.paymentIntent.status = 'succeeded';
  
  await reservation.save();

  res.status(200).json({
    success: true,
    message: 'Payment confirmed successfully',
    data: {
      payment: {
        id: paymentResult.id,
        amount: paymentResult.amount,
        currency: paymentResult.currency,
        status: paymentResult.status,
        receiptUrl: paymentResult.receiptUrl
      },
      reservation: {
        id: reservation._id,
        status: reservation.status,
        paymentStatus: reservation.paymentStatus,
        confirmationCode: reservation.confirmationCode
      }
    }
  });
});

// @desc    Get payment status for reservation
// @route   GET /api/payments/status/:reservationId
// @access  Private
const getPaymentStatus = asyncHandler(async (req, res) => {
  const { reservationId } = req.params;

  // Validate reservation ID format
  if (!reservationId || !/^[0-9a-fA-F]{24}$/.test(reservationId)) {
    console.error('Invalid reservation ID format:', reservationId);
    return res.status(400).json({
      success: false,
      message: 'Invalid reservation ID format'
    });
  }

  const reservation = await Reservation.findById(reservationId)
    .populate('property', 'title host')
    .populate('guest', 'name email');

  if (!reservation) {
    return res.status(404).json({
      success: false,
      message: 'Reservation not found'
    });
  }

  // Check if user owns this reservation or is the host
  if (!reservation.guest || !reservation.property) {
    return res.status(500).json({
      success: false,
      message: 'Reservation data incomplete'
    });
  }

  const isGuest = reservation.guest._id.toString() === req.user._id.toString();
  const isHost = reservation.property.host.toString() === req.user._id.toString();
  
  if (!isGuest && !isHost && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to view this payment'
    });
  }

  res.status(200).json({
    success: true,
    data: {
      reservationId: reservation._id,
      paymentStatus: reservation.paymentStatus,
      reservationStatus: reservation.status,
      amount: reservation.pricing.total,
      currency: reservation.pricing.currency,
      paymentDetails: reservation.paymentDetails,
      paymentIntent: reservation.paymentIntent ? {
        id: reservation.paymentIntent.id,
        status: reservation.paymentIntent.status,
        amount: reservation.paymentIntent.amount,
        currency: reservation.paymentIntent.currency
      } : null
    }
  });
});

// @desc    Handle payment webhook (for payment gateway callbacks)
// @route   POST /api/payments/webhook
// @access  Public (but should be secured with webhook signature)
const handlePaymentWebhook = asyncHandler(async (req, res) => {
  const { type, data } = req.body;

  // In a real implementation, verify webhook signature
  // const signature = req.headers['stripe-signature'];
  // const event = stripe.webhooks.constructEvent(req.body, signature, process.env.STRIPE_WEBHOOK_SECRET);

  switch (type) {
    case 'payment_intent.succeeded':
      await handlePaymentSuccess(data.object);
      break;
    case 'payment_intent.payment_failed':
      await handlePaymentFailure(data.object);
      break;
    default:
      console.log(`Unhandled webhook type: ${type}`);
  }

  res.status(200).json({ received: true });
});

// Helper function to handle successful payment
const handlePaymentSuccess = async (paymentIntent) => {
  const reservation = await Reservation.findOne({
    'paymentIntent.id': paymentIntent.id
  });

  if (reservation) {
    reservation.paymentStatus = 'paid';
    reservation.status = 'confirmed';
    reservation.paymentDetails = {
      transactionId: paymentIntent.id,
      paidAt: new Date(),
      amount: paymentIntent.amount,
      currency: paymentIntent.currency
    };
    await reservation.save();
  }
};

// Helper function to handle failed payment
const handlePaymentFailure = async (paymentIntent) => {
  const reservation = await Reservation.findOne({
    'paymentIntent.id': paymentIntent.id
  });

  if (reservation) {
    reservation.paymentStatus = 'failed';
    reservation.paymentDetails = {
      transactionId: paymentIntent.id,
      failedAt: new Date(),
      failureReason: paymentIntent.last_payment_error?.message || 'Payment failed'
    };
    await reservation.save();
  }
};

module.exports = {
  createPaymentIntent,
  confirmPayment,
  getPaymentStatus,
  handlePaymentWebhook
};
