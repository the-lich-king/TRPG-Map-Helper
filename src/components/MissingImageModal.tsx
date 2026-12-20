import { AlertTriangle, FolderSearch } from 'lucide-react';
import type { MapRecord } from '../types/map';

interface MissingImageModalProps {
  map: MapRecord;
  queueIndex: number;
  queueTotal: number;
  isPicking: boolean;
  onSkip: () => void;
  onSelect: () => void;
}

export function MissingImageModal({
  map,
  queueIndex,
  queueTotal,
  isPicking,
  onSkip,
  onSelect,
}: MissingImageModalProps) {
  const displayImg = map.imageName || map.imagePath || map.name;

  return (
    <div className="modal-backdrop">
      <div className="modal-card" role="dialog" aria-modal="true">
        <div className="modal-header">
          <div className="modal-icon">
            <AlertTriangle size={20} />
          </div>
          <div className="modal-title-group">
            <h3>底图路径失效</h3>
            {queueTotal > 1 && (
              <span className="modal-queue-pill">
                第 {queueIndex + 1} / {queueTotal} 张
              </span>
            )}
          </div>
        </div>

        <p className="modal-message">
          未在您的设备上获取到 <strong>{displayImg}</strong> 图片，请重新选择底图位置
        </p>

        <div className="modal-meta">
          <div>地图名称：{map.name}</div>
          <div className="modal-path" title={map.imagePath}>
            原记录路径：{map.imagePath || '（无路径）'}
          </div>
        </div>

        <div className="modal-actions">
          <button
            type="button"
            className="btn"
            disabled={isPicking}
            onClick={onSkip}
          >
            跳过
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={isPicking}
            onClick={onSelect}
          >
            <FolderSearch size={15} />
            {isPicking ? '等待选择…' : '选择'}
          </button>
        </div>
      </div>
    </div>
  );
}
