const express = require('express');
const cors = require('cors');
const path = require('path');

const templateRoutes = require('./routes/templates');
const validateRoutes = require('./routes/validate');

const app = express();
const PORT = 4000;

// [보안] CORS: 로컬호스트만 허용
app.use(cors({
  origin: ['http://localhost:3000', 'http://localhost:5173', 'http://127.0.0.1:3000', 'http://127.0.0.1:5173'],
  credentials: true
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ limit: '1mb' }));

app.use('/api/templates', templateRoutes);
app.use('/api/validate', validateRoutes);

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
