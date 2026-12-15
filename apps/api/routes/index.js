const express = require('express')
const router = express.Router()
const jsonController = require('../controllers/jsonController')

router.get('/', jsonController.getDefault)
router.get('/resources', jsonController.getAllList)
router.put('/resources/:key', jsonController.changeData)
router.post('/resources', jsonController.changeData)
router.delete('/resources/:key', jsonController.changeData)
router.get('/download/example', jsonController.downloadExampleFile)

module.exports = router
