import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  formatOutput,
  printOutput,
  printError,
  printSuccess,
  formatDate,
  formatNumber,
  truncate,
} from '../src/lib/output.js';

describe('Output Module', () => {
  describe('formatOutput', () => {
    describe('JSON format', () => {
      it('should format object as pretty JSON', () => {
        const data = { name: 'test', value: 123 };
        const result = formatOutput(data, 'json');
        expect(result).toBe(JSON.stringify(data, null, 2));
      });

      it('should format array as pretty JSON', () => {
        const data = [{ id: 1 }, { id: 2 }];
        const result = formatOutput(data, 'json');
        expect(result).toBe(JSON.stringify(data, null, 2));
      });

      it('should format primitive values', () => {
        expect(formatOutput('test', 'json')).toBe('"test"');
        expect(formatOutput(123, 'json')).toBe('123');
        expect(formatOutput(true, 'json')).toBe('true');
      });
    });

    describe('Table format', () => {
      it('should format array of objects as table', () => {
        const data = [
          { id: '1', name: 'Test 1' },
          { id: '2', name: 'Test 2' },
        ];
        const result = formatOutput(data, 'table');

        expect(result).toContain('id');
        expect(result).toContain('name');
        expect(result).toContain('Test 1');
        expect(result).toContain('Test 2');
        expect(result).toContain('|');
        expect(result).toContain('+');
      });

      it('should handle empty array', () => {
        const result = formatOutput([], 'table');
        expect(result).toBe('No records found.');
      });

      it('should format single object as key-value pairs', () => {
        const data = { id: '123', name: 'Test' };
        const result = formatOutput(data, 'table');

        expect(result).toContain('id');
        expect(result).toContain('123');
        expect(result).toContain('name');
        expect(result).toContain('Test');
        expect(result).toContain(':');
      });

      it('should truncate long values', () => {
        const data = [{ text: 'A'.repeat(100) }];
        const result = formatOutput(data, 'table');

        expect(result).toContain('...');
        // Value should be truncated to 50 chars max
        expect(result).not.toContain('A'.repeat(60));
      });

      it('should handle null and undefined values', () => {
        const data = [{ name: null, value: undefined }];
        const result = formatOutput(data, 'table');

        expect(result).not.toContain('null');
        expect(result).not.toContain('undefined');
      });
    });

    describe('CSV format', () => {
      it('should format array as CSV', () => {
        const data = [
          { id: '1', name: 'Test 1' },
          { id: '2', name: 'Test 2' },
        ];
        const result = formatOutput(data, 'csv');

        const lines = result.split('\n');
        expect(lines[0]).toContain('id');
        expect(lines[0]).toContain('name');
        expect(lines[1]).toContain('1');
        expect(lines[1]).toContain('Test 1');
      });

      it('should escape CSV values with commas', () => {
        const data = [{ text: 'Hello, World' }];
        const result = formatOutput(data, 'csv');

        expect(result).toContain('"Hello, World"');
      });

      it('should escape CSV values with quotes', () => {
        const data = [{ text: 'Say "Hello"' }];
        const result = formatOutput(data, 'csv');

        expect(result).toContain('""Hello""');
      });

      it('should handle empty array', () => {
        const result = formatOutput([], 'csv');
        expect(result).toBe('');
      });
    });

    it('should default to JSON format', () => {
      const data = { test: true };
      const result = formatOutput(data);
      expect(result).toBe(JSON.stringify(data, null, 2));
    });
  });

  describe('printOutput', () => {
    let consoleSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
      consoleSpy.mockRestore();
    });

    it('should print to console', () => {
      printOutput({ test: true }, 'json');
      expect(consoleSpy).toHaveBeenCalled();
    });

    it('should format output before printing', () => {
      const data = { test: true };
      printOutput(data, 'json');
      expect(consoleSpy).toHaveBeenCalledWith(JSON.stringify(data, null, 2));
    });
  });

  describe('printError', () => {
    let consoleSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
      consoleSpy.mockRestore();
    });

    it('should print error message to stderr', () => {
      printError('Something went wrong');
      expect(consoleSpy).toHaveBeenCalledWith('Error: Something went wrong');
    });
  });

  describe('printSuccess', () => {
    let consoleSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
      consoleSpy.mockRestore();
    });

    it('should print success message', () => {
      printSuccess('Operation completed');
      expect(consoleSpy).toHaveBeenCalledWith('Success: Operation completed');
    });
  });

  describe('formatDate', () => {
    it('should format ISO date string', () => {
      const result = formatDate('2024-01-15T10:30:00Z');
      expect(result).toBeTruthy();
      expect(typeof result).toBe('string');
    });

    it('should handle invalid dates', () => {
      const result = formatDate('invalid');
      expect(result).toBe('Invalid Date');
    });
  });

  describe('formatNumber', () => {
    it('should format number with commas', () => {
      expect(formatNumber(1000)).toBe('1,000');
      expect(formatNumber(1000000)).toBe('1,000,000');
    });

    it('should handle small numbers', () => {
      expect(formatNumber(0)).toBe('0');
      expect(formatNumber(999)).toBe('999');
    });

    it('should handle decimal numbers', () => {
      const result = formatNumber(1234.56);
      expect(result).toContain('1,234');
    });
  });

  describe('truncate', () => {
    it('should truncate long strings', () => {
      const result = truncate('This is a very long string', 15);
      expect(result).toBe('This is a ve...');
      expect(result.length).toBe(15);
    });

    it('should not truncate short strings', () => {
      const result = truncate('Short', 10);
      expect(result).toBe('Short');
    });

    it('should handle exact length', () => {
      const result = truncate('Exact', 5);
      expect(result).toBe('Exact');
    });

    it('should handle strings shorter than ellipsis', () => {
      const result = truncate('Hi', 2);
      expect(result).toBe('Hi');
    });
  });
});
