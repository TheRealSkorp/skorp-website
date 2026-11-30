// Crop, trim, scale and re-encode a video to a small silent H.264 MP4.
// Usage: swift clip.swift <in> <out.mp4> <start> <end> <cropX> <cropTopY> <cropW> <cropH> <outW> <outH> <fps> <bitrate>
// Crop rect is in source pixels with a top-left origin.
import AVFoundation
import CoreImage

let a = CommandLine.arguments
let src = URL(fileURLWithPath: a[1]), dst = URL(fileURLWithPath: a[2])
let start = Double(a[3])!, end = Double(a[4])!
let cx = Double(a[5])!, cy = Double(a[6])!, cw = Double(a[7])!, ch = Double(a[8])!
let ow = Int(a[9])!, oh = Int(a[10])!, fps = Int32(a[11])!, bitrate = Int(a[12])!

let asset = AVURLAsset(url: src)
let sem = DispatchSemaphore(value: 0)
var track: AVAssetTrack!
var natural = CGSize.zero
Task {
    track = try! await asset.loadTracks(withMediaType: .video).first!
    natural = try! await track.load(.naturalSize)
    sem.signal()
}
sem.wait()
print("source \(natural)")

let scale = Double(ow) / cw
let comp = AVMutableVideoComposition(asset: asset) { req in
    // CIImage has a bottom-left origin
    let rect = CGRect(x: cx, y: natural.height - cy - ch, width: cw, height: ch)
    let img = req.sourceImage
        .cropped(to: rect)
        .transformed(by: CGAffineTransform(translationX: -rect.minX, y: -rect.minY))
        .transformed(by: CGAffineTransform(scaleX: scale, y: scale))
        .cropped(to: CGRect(x: 0, y: 0, width: ow, height: oh))
    req.finish(with: img, context: nil)
}
comp.renderSize = CGSize(width: ow, height: oh)
comp.frameDuration = CMTime(value: 1, timescale: fps)

let reader = try! AVAssetReader(asset: asset)
reader.timeRange = CMTimeRange(start: CMTime(seconds: start, preferredTimescale: 600),
                               end: CMTime(seconds: end, preferredTimescale: 600))
let out = AVAssetReaderVideoCompositionOutput(videoTracks: [track],
    videoSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
out.videoComposition = comp
reader.add(out)

try? FileManager.default.removeItem(at: dst)
let writer = try! AVAssetWriter(outputURL: dst, fileType: .mp4)
writer.shouldOptimizeForNetworkUse = true
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
    AVVideoCodecKey: AVVideoCodecType.h264,
    AVVideoWidthKey: ow, AVVideoHeightKey: oh,
    AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: bitrate,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoMaxKeyFrameIntervalKey: Int(fps) * 2,
        AVVideoExpectedSourceFrameRateKey: Int(fps),
    ],
])
input.expectsMediaDataInRealTime = false
writer.add(input)

reader.startReading()
writer.startWriting()
writer.startSession(atSourceTime: CMTime(seconds: start, preferredTimescale: 600))

var frames = 0
while reader.status == .reading {
    if input.isReadyForMoreMediaData {
        guard let buf = out.copyNextSampleBuffer() else { break }
        input.append(buf)
        frames += 1
    } else {
        usleep(2000)
    }
}
input.markAsFinished()
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }
done.wait()
print("frames \(frames) reader \(reader.status.rawValue) writer \(writer.status.rawValue) \(writer.error.map { "\($0)" } ?? "")")
