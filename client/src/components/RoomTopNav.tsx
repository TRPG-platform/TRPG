import HeaderAccountActions from './HeaderAccountActions';
import TopNavBackButton from './TopNavBackButton';
import './RoomTopNav.css';

interface RoomTopNavProps {
  roomCode?: string;
  backLabel: string;
  onBack: () => void;
}

export default function RoomTopNav({ roomCode, backLabel, onBack }: RoomTopNavProps) {
  return (
    <header className="room-top-nav">
      <div className="top-nav__start room-top-nav__brand">
        <TopNavBackButton label={backLabel} onClick={onBack} />
        <span className="top-nav__logo">TAKOYAKI</span>
      </div>
      {roomCode && <span>房號 {roomCode}</span>}
      <HeaderAccountActions />
    </header>
  );
}
