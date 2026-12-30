export const openPoseJoints = Object.freeze(['nose', 'neck', 'rightShoulder', 'rightElbow', 'rightWrist',
  'leftShoulder', 'leftElbow', 'leftWrist', 'rightHip', 'rightKnee', 'rightAnkle', 'leftHip',
  'leftKnee', 'leftAnkle', 'rightEye', 'leftEye', 'rightEar', 'leftEar']);

export function validateOpenPosePeople(people) {
  if (!Array.isArray(people) || !people.length || people.length > 8) throw new TypeError('Invalid OpenPose people.');
  return people.map(person => {
    if (!person || typeof person !== 'object' || Array.isArray(person) || Object.keys(person).some(key => !openPoseJoints.includes(key))) {
      throw new TypeError('Invalid OpenPose joints.');
    }
    const joints = Object.fromEntries(Object.entries(person).map(([key, point]) => {
      if (point === null) return [key, null];
      if (!Array.isArray(point) || point.length !== 2 || !point.every(n => Number.isFinite(n) && n >= 0 && n <= 1)) {
        throw new TypeError('Invalid OpenPose coordinate.');
      }
      return [key, [...point]];
    }));
    if (Object.values(joints).filter(Boolean).length < 2) throw new TypeError('Insufficient OpenPose joints.');
    return joints;
  });
}
