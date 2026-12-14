import { PageHeader } from '@/components/shell';
import { AnalystChat } from '@/components/analyst-chat';

export default function Analyst() {
  return (
    <div>
      <PageHeader kicker="Conversational SOC" title="AI Security Analyst" />
      <div className="panel panel-corner h-[calc(100dvh-170px)] min-h-[420px] overflow-hidden">
        <AnalystChat section="Global" />
      </div>
    </div>
  );
}
