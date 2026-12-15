const path = require('node:path')
const { flatten, mutate } = require('../utils/dataProcessing')

exports.getDefault = (req, res) => res.send('JSON Config Manager API')

exports.getAllList = async (req, res, next) => {
  try {
    res.json(flatten(await req.app.locals.store.read()))
  } catch (error) {
    next(error)
  }
}

exports.changeData = async (req, res, next) => {
  const key = req.method === 'POST' ? req.body?.key : req.params.key
  const value = req.body?.value
  try {
    await req.app.locals.store.change((data) =>
      mutate(data, req.method, key, value)
    )
    if (req.method === 'DELETE') return res.status(204).end()
    res.status(req.method === 'POST' ? 201 : 200).json({ key, value })
  } catch (error) {
    next(error)
  }
}

exports.downloadExampleFile = (req, res) => {
  res.download(path.join(__dirname, '../file/example.xlsx'))
}
