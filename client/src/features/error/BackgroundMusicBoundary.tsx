import { Component, type ReactNode } from 'react';

// 背景音樂的錯誤攔截：背景音樂在路由外面，出錯時只讓音樂消失，網站照常使用。
// React 只有 class 元件能攔截錯誤，所以用一個小的 class 元件包住 <BackgroundMusic>。

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export default class BackgroundMusicBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  render() {
    return this.state.hasError ? null : this.props.children;
  }
}
