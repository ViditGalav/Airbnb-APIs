require('dotenv').config();
const database = require('./src/config/database');
const { seedDatabase } = require('./src/seeders/sampleData');

const runSeed = async () => {
  try {
    console.log('🚀 Connecting to database...');
    await database.connect();
    
    console.log('🌱 Seeding database...');
    await seedDatabase();
    
    console.log('✅ Seeding completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  }
};

runSeed();

