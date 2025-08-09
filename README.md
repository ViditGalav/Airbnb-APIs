# Airbnb Clone Backend API

A production-level backend API for an Airbnb-style property rental platform built with Node.js, Express, and MongoDB.

## 🚀 Features

- **Property Management**: Search, filter, and manage property listings
- **Reservation System**: Complete booking flow with availability checking
- **Authentication**: JWT-based user authentication and authorization
- **Advanced Search**: Text search with location, price, and date filtering
- **Rate Limiting**: Multiple tiers of rate limiting for security
- **Data Validation**: Comprehensive request validation with Joi
- **Error Handling**: Production-level error handling and logging
- **Security**: CORS, Helmet, compression, and input sanitization

## 🏗️ Architecture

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

## 📋 Prerequisites

- Node.js (v16 or higher)
- MongoDB (v4.4 or higher)
- npm or yarn

## 🛠️ Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd airbnb-backend-api
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment setup**
   ```bash
   cp .env.example .env
   ```
   
   Update `.env` with your configuration:
   ```env
   NODE_ENV=development
   PORT=3000
   MONGODB_URI=mongodb://localhost:27017/airbnb_clone
   JWT_SECRET=your-super-secret-jwt-key
   JWT_EXPIRE=7d
   BCRYPT_ROUNDS=12
   ```

4. **Seed sample data** (optional)
   ```bash
   npm run seed
   ```

5. **Start the server**
   ```bash
   # Development
   npm run dev
   
   # Production
   npm start
   ```

## 📚 API Documentation

### Base URL
```
http://localhost:3000/api
```

### Authentication

All protected routes require the `Authorization` header:
```
Authorization: Bearer <jwt_token>
```

### Rate Limits
- **General**: 100 requests per 15 minutes
- **Authentication**: 5 attempts per 15 minutes
- **Reservations**: 10 attempts per hour

---

## 🔐 Authentication Endpoints

### POST `/api/auth/signup`
Register a new user.

**Request Body:**
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "password123"
}
```

**Response:**
```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "user": {
      "id": "user_id",
      "name": "John Doe",
      "email": "john@example.com",
      "role": "guest"
    },
    "token": "jwt_token"
  }
}
```

### POST `/api/auth/signin`
Login user.

**Request Body:**
```json
{
  "email": "john@example.com",
  "password": "password123"
}
```

### GET `/api/auth/me`
Get current user profile. **(Protected)**

### PUT `/api/auth/profile`
Update user profile. **(Protected)**

### PUT `/api/auth/password`
Change password. **(Protected)**

---

## 🏠 Property Endpoints

### GET `/api/properties`
Search and filter properties.

**Query Parameters:**
- `location` (string): Search text for location
- `checkIn` (date): Check-in date (ISO format)
- `checkOut` (date): Check-out date (ISO format)
- `guests` (number): Number of guests (default: 1)
- `minPrice` (number): Minimum price filter
- `maxPrice` (number): Maximum price filter
- `propertyType` (string): Type of property
- `page` (number): Page number (default: 1)
- `limit` (number): Results per page (default: 20)
- `sortBy` (string): Sort field (price, rating, created)
- `sortOrder` (string): Sort direction (asc, desc)

**Example:**
```
GET /api/properties?location=delhi&guests=2&checkIn=2024-12-01&checkOut=2024-12-05
```

**Response:**
```json
{
  "success": true,
  "data": {
    "properties": [...],
    "pagination": {
      "current": 1,
      "total": 5,
      "hasNext": true,
      "hasPrev": false,
      "totalProperties": 20,
      "totalResults": 95
    }
  }
}
```

### GET `/api/properties/:id`
Get single property details.

### POST `/api/properties/:id/availability`
Check property availability for specific dates.

**Request Body:**
```json
{
  "checkIn": "2024-12-01T00:00:00.000Z",
  "checkOut": "2024-12-05T00:00:00.000Z",
  "guests": 2
}
```

### POST `/api/properties/:id/pricing`
Calculate pricing for specific dates.

### POST `/api/properties`
Create new property. **(Protected - Host only)**

### PUT `/api/properties/:id`
Update property. **(Protected - Host only)**

### DELETE `/api/properties/:id`
Delete property. **(Protected - Host only)**

---

## 📅 Reservation Endpoints

### POST `/api/reservations`
Create new reservation. **(Protected - Guest only)**

**Request Body:**
```json
{
  "property": "property_id",
  "checkIn": "2024-12-01T00:00:00.000Z",
  "checkOut": "2024-12-05T00:00:00.000Z",
  "guests": {
    "adults": 2,
    "children": 0,
    "infants": 0
  },
  "specialRequests": "Late check-in please",
  "communicationPreferences": {
    "email": true,
    "sms": false
  }
}
```

### GET `/api/reservations`
Get user's reservations. **(Protected)**

**Query Parameters:**
- `page` (number): Page number
- `limit` (number): Results per page
- `status` (string): Filter by status

### GET `/api/reservations/:id`
Get single reservation details. **(Protected)**

### PATCH `/api/reservations/:id/status`
Update reservation status. **(Protected)**

**Request Body:**
```json
{
  "status": "confirmed"
}
```

**Valid Status Transitions:**
- `pending` → `confirmed` (Host/Admin)
- `pending` → `cancelled` (Guest/Host/Admin)
- `confirmed` → `cancelled` (Guest/Host/Admin)
- `confirmed` → `checked-in` (Host/Admin)
- `checked-in` → `checked-out` (Host/Admin)
- `checked-out` → `completed` (Host/Admin)

### DELETE `/api/reservations/:id`
Cancel reservation. **(Protected)**

### GET `/api/reservations/host`
Get host's reservations. **(Protected - Host only)**

### GET `/api/reservations/stats`
Get reservation statistics. **(Protected)**

---

## 📊 Data Models

### User Model
```javascript
{
  name: String (required),
  email: String (required, unique),
  password: String (required, hashed),
  role: String (guest|host|admin),
  isActive: Boolean,
  lastLogin: Date,
  createdAt: Date
}
```

### Property Model
```javascript
{
  title: String (required),
  description: String (required),
  type: String (apartment|house|villa|cabin|farm-stay|...),
  location: {
    address: String,
    city: String,
    state: String,
    country: String,
    coordinates: { latitude: Number, longitude: Number }
  },
  capacity: {
    guests: Number,
    bedrooms: Number,
    beds: Number,
    bathrooms: Number
  },
  pricing: {
    basePrice: Number,
    currency: String,
    cleaningFee: Number,
    serviceFee: Number
  },
  images: [{ url: String, caption: String, isPrimary: Boolean }],
  amenities: [{ name: String, category: String }],
  rules: {
    checkIn: String,
    checkOut: String,
    minStay: Number,
    maxStay: Number,
    instantBook: Boolean
  },
  host: ObjectId (User),
  status: String (active|inactive|suspended),
  rating: { average: Number, count: Number }
}
```

### Reservation Model
```javascript
{
  property: ObjectId (Property),
  guest: ObjectId (User),
  checkIn: Date,
  checkOut: Date,
  guests: {
    adults: Number,
    children: Number,
    infants: Number
  },
  pricing: {
    basePrice: Number,
    nights: Number,
    baseTotal: Number,
    cleaningFee: Number,
    serviceFee: Number,
    total: Number
  },
  status: String (pending|confirmed|cancelled|checked-in|checked-out|completed),
  paymentStatus: String (pending|paid|refunded|failed),
  specialRequests: String,
  confirmationCode: String,
  cancellation: {
    cancelledAt: Date,
    cancelledBy: ObjectId,
    reason: String,
    refundAmount: Number
  }
}
```

---

## 🔍 Key Features Deep Dive

### **Reservation Process**

The reservation system is the core feature with comprehensive validation:

1. **Availability Check**: Ensures no conflicting bookings
2. **Capacity Validation**: Verifies guest count doesn't exceed property limits
3. **Stay Duration**: Enforces minimum/maximum stay requirements
4. **Pricing Calculation**: Dynamic pricing with fees and taxes
5. **Status Management**: Proper state transitions with authorization
6. **Cancellation Policy**: Refund calculation based on timing

### **Search & Filtering**

Advanced search capabilities:
- **Text Search**: MongoDB text indexing across multiple fields
- **Geographic Search**: Location-based filtering
- **Date Filtering**: Availability-aware results
- **Price Range**: Min/max price filtering
- **Guest Capacity**: Capacity-based filtering
- **Sorting**: Multiple sort options with proper indexing

### **Security Implementation**

Production-level security measures:
- **Rate Limiting**: Tiered limits for different endpoints
- **Input Validation**: Joi-based schema validation
- **SQL Injection Prevention**: MongoDB parameterized queries
- **XSS Protection**: Input sanitization and CSP headers
- **Authentication**: JWT with proper expiration
- **Authorization**: Role-based access control

---

## 🧪 Sample Data

Run the seeder to get sample data:

```bash
npm run seed
```

**Sample Credentials:**
- **Host**: `host@example.com` / `password123`
- **Guest**: `guest@example.com` / `password123`
- **Admin**: `admin@example.com` / `password123`

---

## 🚀 Production Deployment

### Environment Variables
```env
NODE_ENV=production
PORT=3000
MONGODB_URI=mongodb://your-production-db
JWT_SECRET=your-production-secret
BCRYPT_ROUNDS=12
```

### Recommended Production Setup
- Use PM2 for process management
- Set up MongoDB replica set
- Configure reverse proxy (Nginx)
- Enable MongoDB SSL/TLS
- Set up monitoring and logging
- Configure backup strategies

---

## 📈 Performance Considerations

### Database Optimization
- **Indexes**: Comprehensive indexing strategy
- **Population**: Selective field population
- **Aggregation**: Efficient data aggregation
- **Connection Pooling**: Optimized connection management

### API Optimization
- **Pagination**: Efficient offset-based pagination
- **Caching**: Response compression
- **Rate Limiting**: Protects against abuse
- **Query Optimization**: Efficient database queries

---

## 🛡️ Error Handling

The API provides consistent error responses:

```json
{
  "success": false,
  "message": "Error description",
  "errors": [
    {
      "field": "field_name",
      "message": "Field-specific error"
    }
  ]
}
```

**HTTP Status Codes:**
- `200` - Success
- `201` - Created
- `400` - Bad Request / Validation Error
- `401` - Unauthorized
- `403` - Forbidden
- `404` - Not Found
- `429` - Too Many Requests
- `500` - Internal Server Error

---

## 📝 API Testing

Use tools like Postman or curl to test the API:

```bash
# Health check
curl http://localhost:3000/health

# Get properties
curl http://localhost:3000/api/properties

# Login
curl -X POST http://localhost:3000/api/auth/signin \
  -H "Content-Type: application/json" \
  -d '{"email":"guest@example.com","password":"password123"}'

# Create reservation (with token)
curl -X POST http://localhost:3000/api/reservations \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "property":"PROPERTY_ID",
    "checkIn":"2024-12-01T00:00:00.000Z",
    "checkOut":"2024-12-05T00:00:00.000Z",
    "guests":{"adults":2,"children":0,"infants":0}
  }'
```

---

## 🏆 Production Quality Features

✅ **Comprehensive Data Models** with proper relationships and validation  
✅ **Advanced Search** with text indexing and filtering  
✅ **Robust Reservation System** with state management  
✅ **Production Security** with rate limiting and validation  
✅ **Error Handling** with consistent response format  
✅ **Database Optimization** with strategic indexing  
✅ **API Documentation** with clear examples  
✅ **Scalable Architecture** with modular design  
✅ **Performance Optimizations** for production use

This API is designed to handle the complete Airbnb-style booking flow with production-level code quality, comprehensive error handling, and security best practices.

