const mongoose = require('mongoose');
const User = require('../models/User');
const Property = require('../models/Property');
const Reservation = require('../models/Reservation');

const sampleUsers = [
  {
    name: 'John Host',
    email: 'host@example.com',
    password: 'password123',
    role: 'host'
  },
  {
    name: 'Jane Guest',
    email: 'guest@example.com',
    password: 'password123',
    role: 'guest'
  },
  {
    name: 'Admin User',
    email: 'admin@example.com',
    password: 'password123',
    role: 'admin'
  }
];

const sampleProperties = [
  {
    title: 'Heuvels Glampsite - Luxury Farm Stay',
    description: 'Experience the perfect blend of luxury and nature at this stunning farm stay in Wellington, South Africa. Featuring a private hot tub, spectacular mountain views, and modern amenities in a peaceful setting.',
    type: 'farm-stay',
    location: {
      address: '123 Farm Road',
      city: 'Wellington',
      state: 'Western Cape',
      country: 'South Africa',
      coordinates: {
        latitude: -33.6378,
        longitude: 19.0142
      }
    },
    capacity: {
      guests: 2,
      bedrooms: 1,
      beds: 1,
      bathrooms: 1
    },
    pricing: {
      basePrice: 103.98,
      currency: 'USD',
      cleaningFee: 25,
      serviceFee: 15
    },
    images: [
      {
        url: 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4',
        caption: 'Mountain view with hot tub',
        isPrimary: true
      },
      {
        url: 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6',
        caption: 'Luxury accommodation'
      },
      {
        url: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688',
        caption: 'Interior view'
      }
    ],
    amenities: [
      { name: 'Hot tub', category: 'features' },
      { name: 'Mountain view', category: 'location' },
      { name: 'WiFi', category: 'basic' },
      { name: 'Kitchen', category: 'basic' },
      { name: 'Free parking', category: 'basic' },
      { name: 'Fire pit', category: 'features' }
    ],
    rules: {
      checkIn: '15:00',
      checkOut: '11:00',
      minStay: 2,
      maxStay: 14,
      instantBook: true
    },
    isGuestFavorite: true,
    rating: {
      average: 4.98,
      count: 50
    }
  },
  {
    title: 'Modern Apartment in Gurgaon District',
    description: 'Stylish modern apartment in the heart of Gurgaon with all amenities. Perfect for business travelers and tourists alike.',
    type: 'apartment',
    location: {
      address: '456 Business District',
      city: 'Gurgaon',
      state: 'Haryana',
      country: 'India',
      coordinates: {
        latitude: 28.4595,
        longitude: 77.0266
      }
    },
    capacity: {
      guests: 4,
      bedrooms: 2,
      beds: 2,
      bathrooms: 2
    },
    pricing: {
      basePrice: 85,
      currency: 'USD',
      cleaningFee: 20,
      serviceFee: 12
    },
    images: [
      {
        url: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267',
        caption: 'Modern living space',
        isPrimary: true
      },
      {
        url: 'https://images.unsplash.com/photo-1556928946-75eb3c5eeb99',
        caption: 'Bedroom'
      }
    ],
    amenities: [
      { name: 'WiFi', category: 'basic' },
      { name: 'Air conditioning', category: 'basic' },
      { name: 'Kitchen', category: 'basic' },
      { name: 'Gym access', category: 'features' },
      { name: 'Pool', category: 'features' }
    ],
    rules: {
      checkIn: '14:00',
      checkOut: '12:00',
      minStay: 1,
      maxStay: 30,
      instantBook: false
    },
    rating: {
      average: 4.65,
      count: 32
    }
  },
  {
    title: 'Cozy Flat in New Delhi',
    description: 'Perfect location in New Delhi with easy access to metro stations and tourist attractions.',
    type: 'apartment',
    location: {
      address: '789 Central Delhi',
      city: 'New Delhi',
      state: 'Delhi',
      country: 'India',
      coordinates: {
        latitude: 28.6139,
        longitude: 77.2090
      }
    },
    capacity: {
      guests: 3,
      bedrooms: 1,
      beds: 2,
      bathrooms: 1
    },
    pricing: {
      basePrice: 65,
      currency: 'USD',
      cleaningFee: 15,
      serviceFee: 9
    },
    images: [
      {
        url: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688',
        caption: 'Cozy interior',
        isPrimary: true
      }
    ],
    amenities: [
      { name: 'WiFi', category: 'basic' },
      { name: 'Kitchen', category: 'basic' },
      { name: 'Metro nearby', category: 'location' }
    ],
    rules: {
      checkIn: '15:00',
      checkOut: '11:00',
      minStay: 1,
      maxStay: 7,
      instantBook: true
    },
    rating: {
      average: 4.38,
      count: 18
    }
  }
];

const seedDatabase = async () => {
  try {
    console.log('🌱 Starting database seeding...');

    // Clear existing data
    await User.deleteMany({});
    await Property.deleteMany({});
    await Reservation.deleteMany({});
    console.log('🗑️  Cleared existing data');

    // Create users
    const users = await User.create(sampleUsers);
    console.log(`👥 Created ${users.length} users`);

    // Find host and guest users
    const hostUser = users.find(user => user.role === 'host');
    const guestUser = users.find(user => user.role === 'guest');

    // Create properties with host reference
    const propertiesWithHost = sampleProperties.map(property => ({
      ...property,
      host: hostUser._id
    }));

    const properties = await Property.create(propertiesWithHost);
    console.log(`🏠 Created ${properties.length} properties`);

    // Create sample reservations
    const sampleReservations = [
      {
        property: properties[0]._id,
        guest: guestUser._id,
        checkIn: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
        checkOut: new Date(Date.now() + 12 * 24 * 60 * 60 * 1000), // 12 days from now
        guests: {
          adults: 2,
          children: 0,
          infants: 0
        },
        pricing: properties[0].calculateTotalPrice(
          new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          new Date(Date.now() + 12 * 24 * 60 * 60 * 1000),
          2
        ),
        status: 'confirmed',
        paymentStatus: 'paid',
        specialRequests: 'Late check-in requested'
      }
    ];

    const reservations = await Reservation.create(sampleReservations);
    console.log(`📅 Created ${reservations.length} reservations`);

    console.log('✅ Database seeding completed successfully!');
    
    // Log sample credentials
    console.log('\n📋 Sample Login Credentials:');
    console.log('Host: host@example.com / password123');
    console.log('Guest: guest@example.com / password123');
    console.log('Admin: admin@example.com / password123');

  } catch (error) {
    console.error('❌ Error seeding database:', error);
    throw error;
  }
};

module.exports = { seedDatabase };

