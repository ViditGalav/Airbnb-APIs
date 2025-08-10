# Airbnb Clone Backend API

Production-ready backend API for Airbnb-style property rental platform.

## 🚀 Features

- **Property Management**: Search, filter, and manage property listings
- **Reservation System**: Complete booking flow with availability checking
- **Authentication**: JWT-based user authentication and authorization
- **Advanced Search**: Text search with location, price, and date filtering
- **Rate Limiting**: Multiple tiers of rate limiting for security
- **Data Validation**: Comprehensive request validation with Joi
- **Error Handling**: Production-level error handling and logging
- **Security**: CORS, Helmet, compression, and input sanitization

##  Architecture

```
src/
├── config/          # Database configuration
├── controllers/     # Route handlers and business logic
├── middleware/      # Authentication, validation, error handling
├── models/         # MongoDB schemas and models
├── routes/         # API route definitions
├── seeders/        # Sample data for development
└── server.js       # Application entry point
```

##  Prerequisites

- Node.js (v16 or higher)
- MongoDB (v4.4 or higher)
- npm or yarn

## Quick Start

```bash
git clone <repo-url>
cd airbnb-backend-api
npm install

# Setup environment
cp .env.example .env

# Edit .env with your config

```env
   NODE_ENV=development
   PORT=3000
   MONGODB_URI=mongodb://localhost:27017/airbnb_clone
   JWT_SECRET=your-super-secret-jwt-key
   JWT_EXPIRE=7d
   BCRYPT_ROUNDS=12
   ```

# Start
npm run seed (Seed sample data) # Optional
npm run dev   # Development
npm start     # Production
```


## API Endpoints

### Authentication
- `POST /api/auth/signup` - Register user
- `POST /api/auth/signin` - Login user
- `GET /api/auth/me` - Get profile
- `PUT /api/auth/profile` - Update profile

### Properties
- `GET /api/properties` - Search properties
- `GET /api/properties/:id` - Get property details
- `POST /api/properties/:id/availability` - Check availability
- `POST /api/properties/:id/pricing` - Calculate pricing
- `GET /api/properties/saved` - Get wishlist
- `POST /api/properties/:id/save` - Add to wishlist
- `DELETE /api/properties/:id/save` - Remove from wishlist
- `GET /api/properties/:id/calendar` - Get availability calendar

### Reservations
- `POST /api/reservations` - Create reservation
- `GET /api/reservations` - Get user reservations
- `GET /api/reservations/:id` - Get reservation details
- `PATCH /api/reservations/:id/status` - Update status
- `DELETE /api/reservations/:id` - Cancel reservation

### Payments
- `POST /api/payments/create-intent` - Create payment intent
- `POST /api/payments/confirm` - Confirm payment
- `GET /api/payments/status/:reservationId` - Get payment status

### Phone Verification
- `PUT /api/auth/phone` - Update phone number
- `POST /api/auth/phone/send-code` - Send verification code
- `POST /api/auth/phone/verify` - Verify phone number

## Sample Data

```bash
npm run seed
```

**Test Users:**
- Host: `host@example.com` / `password123`
- Guest: `guest@example.com` / `password123`
- Admin: `admin@example.com` / `password123`

## Testing

```bash
npm run test:flow
```

## Features

✅ Property search and filtering  
✅ Complete reservation system  
✅ Payment processing  
✅ Phone verification  
✅ Wishlist management  
✅ Calendar availability  
✅ JWT authentication  
✅ Rate limiting  
✅ Input validation  
✅ Error handling  
✅ Security middleware  

## Tech Stack

- Node.js + Express
- MongoDB + Mongoose
- JWT Authentication
- Joi Validation
- bcryptjs
- Rate limiting
- Security middleware

