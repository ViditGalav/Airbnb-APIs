# 🚀 Quick Start Guide

Get the Airbnb Clone API up and running in 5 minutes!

## Prerequisites
- Node.js (v16+)
- MongoDB (running locally or cloud)
- Git

## 1. Setup

```bash
# Install dependencies
npm install

# Create environment file
cp .env.example .env
```

## 2. Configure Environment

Edit `.env` file:
```env
NODE_ENV=development
PORT=3000
MONGODB_URI=mongodb://localhost:27017/airbnb_clone
JWT_SECRET=your-super-secret-jwt-key
JWT_EXPIRE=7d
BCRYPT_ROUNDS=12
```

## 3. Seed Sample Data

```bash
npm run seed
```

This creates:
- 3 sample users (host, guest, admin)
- 3 sample properties
- 1 sample reservation

## 4. Start Server

```bash
npm run dev
```

Server will run on `http://localhost:3000`

## 5. Test the API

### Health Check
```bash
curl http://localhost:3000/health
```

### Login as Guest
```bash
curl -X POST http://localhost:3000/api/auth/signin \
  -H "Content-Type: application/json" \
  -d '{"email":"guest@example.com","password":"password123"}'
```

### Search Properties
```bash
curl "http://localhost:3000/api/properties?location=delhi&guests=2"
```

### Test Complete Reservation Flow
```bash
npm run test:flow
```

## 🎯 Sample Credentials

- **Guest**: `guest@example.com` / `password123`
- **Host**: `host@example.com` / `password123`  
- **Admin**: `admin@example.com` / `password123`

## 📖 Next Steps

1. Read the full [README.md](README.md) for complete API documentation
2. Use Postman or curl to test all endpoints
3. Check the reservation flow test results
4. Explore the production-level code structure

## 🔗 Key Endpoints

- **Auth**: `POST /api/auth/signin`
- **Properties**: `GET /api/properties`
- **Reservations**: `POST /api/reservations`
- **Health**: `GET /health`

The API is designed to handle the complete Airbnb booking experience with production-level quality and comprehensive error handling.

