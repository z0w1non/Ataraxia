import { createVideoEditApplication } from '../application/video-edit-application.js';
import { createFfmpegMediaProcessing } from '../platform/ffmpeg-media-processing.js';
import { createGeneratedVideoStorage } from '../platform/generated-video-storage.js';
import { createVideoQualityAssessment } from '../application/video-quality-assessment.js';
import { createVideoSubtitleContentAssessment } from '../application/video-subtitle-content-assessment.js';

export function createVideoEditRuntime({ ffmpeg, ffprobe, outputRoot, videoRoot, canRead, run, vision, transcription } = {}) {
  const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot, ...(run ? { run } : {}) });
  const storage = createGeneratedVideoStorage({ root: videoRoot, canRead });
  return Object.freeze({ storage, async thumbnail(ref, { signal } = {}) {
    const source = await storage.read(ref, { signal });
    const bytes = await processing.readVideoFrame(source.path, 0, { signal });
    await storage.read(ref, { signal });
    return bytes;
  }, assess: vision ? createVideoQualityAssessment({ readAuthorized: storage.read,
    probe: processing.probe, readFrame: processing.readVideoFrame, readMotionSample: processing.readMotionSample,
    readSubtitlePackets: processing.readSubtitlePackets, readAudioActivity: processing.readVideoAudioActivity,
    checkVision: vision.check, evaluateFrame: vision.evaluateFrame, evaluateSequence: vision.evaluateSequence,
    ...(typeof vision.evaluateSequence === 'function' ? { evaluateMotion: (frames, request, options) =>
      vision.evaluateSequence(frames, request, { ...options, motion: true }) } : {}),
    ...(transcription ? { assessSubtitleContent: createVideoSubtitleContentAssessment({
      readText: processing.readSubtitleText, readPcm: processing.readVideoAudioActivity,
      checkTranscription: transcription.check, transcribe: transcription.transcribe }) } : {}) }) : null,
    edit: createVideoEditApplication({ readAuthorized: storage.read,
    editVideo: processing.editVideo, save: storage.save, release: processing.release }),
    async importVideo(file, { signal, originSession } = {}) {
      if (typeof file !== 'string' || !file.toLowerCase().endsWith('.mp4')) throw new TypeError('An MP4 file is required.');
      const metadata = await processing.probe(file, { signal });
      if (!metadata.streams.some(stream => stream.codec_type === 'video')) throw new Error('Video stream is required.');
      const ref = await storage.save({ file, metadata, originSession }, { signal });
      return { ...ref, streams: metadata.streams };
    } });
}
