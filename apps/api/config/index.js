const path = require('node:path')

module.exports = {
  port: process.env.PORT ? Number(process.env.PORT) : 3030,
  jsonPath:
    process.env.CONFIG_DATA_FILE || path.join(__dirname, '../mockData/DB.json'),
}
