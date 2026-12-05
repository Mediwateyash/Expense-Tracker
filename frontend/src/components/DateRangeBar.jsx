import { Calendar } from 'lucide-react';
import { DATE_RANGE_OPTIONS } from '../utils/format';

export default function DateRangeBar({
  range,
  startDate,
  endDate,
  onChange,
  compact = false,
}) {
  const handleRangeSelect = (nextRange) => {
    onChange({
      range: nextRange,
      startDate: nextRange === 'custom' ? startDate : '',
      endDate: nextRange === 'custom' ? endDate : '',
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 mr-1">
          <Calendar className="w-3.5 h-3.5 text-navy-600" />
          Period:
        </span>
        {compact ? (
          <select
            value={range}
            onChange={(e) => handleRangeSelect(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-800 focus:border-navy-600 focus:outline-none"
          >
            {DATE_RANGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {DATE_RANGE_OPTIONS.map((opt) => {
              const active = range === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleRangeSelect(opt.value)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors border ${
                    active
                      ? 'bg-navy-800 text-white border-navy-800'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {range === 'custom' && (
        <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-200 rounded-lg p-2.5 w-fit">
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            From
            <input
              type="date"
              value={startDate}
              onChange={(e) => onChange({ range: 'custom', startDate: e.target.value, endDate })}
              className="h-8 rounded border border-slate-300 px-2 text-xs text-slate-800 focus:border-navy-600 focus:outline-none"
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            To
            <input
              type="date"
              value={endDate}
              onChange={(e) => onChange({ range: 'custom', startDate, endDate: e.target.value })}
              className="h-8 rounded border border-slate-300 px-2 text-xs text-slate-800 focus:border-navy-600 focus:outline-none"
            />
          </label>
        </div>
      )}
    </div>
  );
}
