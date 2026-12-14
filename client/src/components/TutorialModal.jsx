import { useEffect, useRef } from 'react';
import { CheckCircle2, PlayCircle } from 'lucide-react';
import { Button, Modal } from './ui.jsx';

export const TUTORIAL_VIDEO_SRC = '/tutorial/zaker-tutorial.mp4';

const POINTS = ['التسجيل والدخول', 'المواد والانضمام', 'رفع الملخص واعتماده'];

export default function TutorialModal({ open, onClose, onFinished }) {
  const videoRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    const attempt = video.play();
    if (attempt?.catch) attempt.catch(() => {});
  }, [open]);

  const stop = () => videoRef.current?.pause();
  const close = () => {
    stop();
    onClose?.();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="دليل الاستخدام"
      subtitle="في أقل من دقيقتين: كيف تنشئ حسابك، وتنضم إلى مادتك، وترفع أول ملخص معتمد."
      size="lg"
      footer={(
        <div className="tutorial-foot">
          <span className="tiny muted">يمكنك إعادة مشاهدة الفيديو في أي وقت من ملفك الشخصي.</span>
          <Button icon={PlayCircle} onClick={close}>شاهدت الشرح، لنبدأ</Button>
        </div>
      )}
    >
      <div className="tutorial-video-wrap">
        <video
          ref={videoRef}
          src={TUTORIAL_VIDEO_SRC}
          poster="/tutorial/poster.jpg"
          controls
          playsInline
          preload="metadata"
          onEnded={() => { stop(); onFinished?.(); }}
        />
      </div>
      <div className="tutorial-points">
        {POINTS.map((point) => (
          <span key={point}><CheckCircle2 size={14} /> {point}</span>
        ))}
      </div>
    </Modal>
  );
}
