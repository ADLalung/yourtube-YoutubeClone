import video from "../Models/Video.js"
import like from "../Models/Like.js"

export const handlelike = async (req, res) => {
  const { userId } = req.body
  const { videoId } = req.params
  try {
    const exisitinglike = await like.findOne({
      viewer: userId,
      videoid: videoId,
    });
    if (exisitinglike) {
      await like.findByIdAndDelete(exisitinglike._id)
      await video.findByIdAndUpdate(videoId, { $inc: { Like: -1 } })
      return res.status(200).json({ liked: false })
    } else {
      await like.create({ viewer: userId, videoid: videoId })
      await video.findByIdAndUpdate(videoId, { $inc: { Like: 1 } })
      return res.status(200).json({ liked: true })
    }
  } catch (error) {
    console.error(" error:", error);
    return res.status(500).json({ message: "Something went wrong" })
  }
};

export const getallLikedVideo = async (req, res) => {
  const { userId } = req.params
  try {
    const likevideo = await like
      .find({ viewer: userId })
      .populate({
        path: "videoid",
        model: "videofiles",
      })
      .exec();
    return res.status(200).json(likevideo.filter((item) => Boolean(item.videoid)))
  } catch (error) {
    console.error(" error:", error)
    return res.status(500).json({ message: "Something went wrong" })
  }
};