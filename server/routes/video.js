import express from 'express'
import { uploadvideo, getallvideo, deletevideo } from '../controllers/video.js'
import upload from '../filehelper/filehelper.js'

const routes = express.Router()

routes.get("/getall", getallvideo)
routes.post("/upload", upload.single("file"), uploadvideo)
routes.delete("/delete/:id", deletevideo)

export default routes;
