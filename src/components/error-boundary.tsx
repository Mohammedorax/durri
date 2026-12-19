'use client';
import { tr } from '@/lib/i18n';

// حد خطأ حول كل شاشة: خطأ التصيير في شاشة واحدة لا يُسقط التطبيق كله إلى شاشة بيضاء
import { Component, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

interface Props { children: ReactNode }
interface State { error: Error | null }

export class ScreenBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(tr('خطأ عرض الشاشة:'), error);
  }

  render() {
    if (this.state.error) {
      return (
        <div role="alert" className="flex flex-col items-center justify-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 py-12 px-4 text-center">
          <p className="text-sm text-destructive">{tr("حدث خطأ غير متوقع أثناء عرض هذه الشاشة.")}</p>
          <p className="text-xs text-muted-foreground max-w-md">{tr("جرّب إعادة المحاولة، وإن استمرت المشكلة فأعد تحميل الصفحة أو تواصل مع مسؤول النظام.")}</p>
          <Button variant="outline" size="sm" onClick={() => this.setState({ error: null })}>{tr("إعادة المحاولة")}</Button>
        </div>
      );
    }
    return this.props.children;
  }
}
