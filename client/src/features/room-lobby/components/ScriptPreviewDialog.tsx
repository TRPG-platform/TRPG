import type { Script, ScriptApiSummary } from '@takoyaki/shared';
import { formatDuration } from '../lobbyFormat';
import InfoDialog from '../../../components/InfoDialog';
import './ScriptPreviewDialog.css';

// 劇本預覽（試做）：大廳左欄點劇本封面或標題時打開，GM 和 PL 都能看。
// 只顯示玩家也能看的資訊（封面、簡介、規則、人數、場景數、時長、標籤），不含劇本內文。

const STATUS_LABELS: Record<ScriptApiSummary['status'], string> = {
  draft: '草稿',
  published: '已發布',
  'in-progress': '進行中',
  completed: '已完成',
};

interface ScriptPreviewDialogProps {
  script: Script | ScriptApiSummary;
  onClose: () => void;
}

export default function ScriptPreviewDialog({ script, onClose }: ScriptPreviewDialogProps) {
  const duration = formatDuration(script.estimatedHoursMin, script.estimatedHoursMax);
  const players =
    script.playerMin === null || script.playerMax === null
      ? '尚未設定'
      : script.playerMin === script.playerMax
      ? `${script.playerMax} 人`
      : `${script.playerMin}–${script.playerMax} 人`;

  return (
    <InfoDialog title="劇本預覽" onClose={onClose}>
      <div className="script-preview">
        {script.coverUrl ? (
          <img
            className="script-preview__cover"
            src={script.coverUrl}
            alt={`${script.title} 封面`}
          />
        ) : (
          <div className="script-preview__cover script-preview__cover--empty" aria-hidden="true" />
        )}
        <div className="script-preview__info">
          <h3 className="script-preview__title">{script.title}</h3>
          <p className="script-preview__status">{STATUS_LABELS[script.status]}</p>
          <dl className="script-preview__meta">
            <div>
              <dt>規則</dt>
              <dd>{script.ruleSystem}</dd>
            </div>
            <div>
              <dt>人數</dt>
              <dd>{players}</dd>
            </div>
            <div>
              <dt>場景</dt>
              <dd>{script.sceneCount} 個</dd>
            </div>
            {duration && (
              <div>
                <dt>時長</dt>
                <dd>{duration}</dd>
              </div>
            )}
          </dl>
          {script.tags.length > 0 && (
            <ul className="script-preview__tags" aria-label="標籤">
              {script.tags.map((tag) => (
                <li key={tag}>{tag}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <h4 className="script-preview__heading">簡介</h4>
      <p className="script-preview__synopsis">{script.synopsis || '這本劇本還沒有簡介。'}</p>
    </InfoDialog>
  );
}
