const express = require('express');

const router = express.Router();

router.get('/health', (req, res) => {
  res.status(200).json({
    data: {
      status: 'ok',
      service: 'gridwatchgh-backend',
    },
  });
});

module.exports = router;
