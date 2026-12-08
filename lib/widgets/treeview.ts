/**
 * treeview.ts - Collapsible hierarchical TreeView widget built on O(viewport) virtualized row rendering.
 */

import { VirtualList, type VirtualListOptions } from './virtuallist.js';
import { getScreenTheme } from '../themes.js';
import { sliceByDisplayWidth, stringDisplayWidth } from '../unicode.js';

export interface TreeNode {
  id: string;
  label: string;
  icon?: string;
  badge?: string | number;
  expanded?: boolean;
  children?: TreeNode[];
  data?: any;
}

interface FlatTreeRow {
  node: TreeNode;
  depth: number;
  parent: TreeNode | null;
  hasChildren: boolean;
  expanded: boolean;
}

export interface TreeViewOptions
  extends Omit<VirtualListOptions<FlatTreeRow>, 'items'> {
  nodes?: TreeNode[];
}

export class TreeView extends VirtualList<FlatTreeRow> {
  type = 'treeview';
  rootNodes: TreeNode[] = [];

  constructor(options: TreeViewOptions = {}) {
    super({
      ...options,
      items: [],
      renderItem: (row, _idx, state) => this.formatTreeRow(row, state),
    });

    if (Array.isArray(options.nodes)) {
      this.setNodes(options.nodes);
    }

    this.bindTreeKeys();
  }

  setNodes(nodes: TreeNode[]): void {
    this.rootNodes = Array.isArray(nodes) ? nodes : [];
    this.rebuildFlatRows(false);
  }

  get selectedNode(): TreeNode | undefined {
    return this.selectedItem?.node;
  }

  toggleNode(node?: TreeNode): void {
    const target = node || this.selectedNode;
    if (
      !target ||
      !Array.isArray(target.children) ||
      target.children.length === 0
    ) {
      return;
    }
    target.expanded = !target.expanded;
    this.emit(target.expanded ? 'expand' : 'collapse', target);
    this.rebuildFlatRows(true);
  }

  expandAll(expanded = true): void {
    const walk = (list: TreeNode[]): void => {
      for (const n of list) {
        if (n.children && n.children.length > 0) {
          n.expanded = expanded;
          walk(n.children);
        }
      }
    };
    walk(this.rootNodes);
    this.rebuildFlatRows(true);
  }

  private rebuildFlatRows(preserveNodeId: boolean): void {
    const prevId = preserveNodeId ? this.selectedNode?.id : undefined;
    const rows: FlatTreeRow[] = [];

    const walk = (
      nodes: TreeNode[],
      depth: number,
      parent: TreeNode | null
    ): void => {
      for (const node of nodes) {
        const hasChildren =
          Array.isArray(node.children) && node.children.length > 0;
        const expanded = hasChildren && Boolean(node.expanded);
        rows.push({
          node,
          depth,
          parent,
          hasChildren,
          expanded,
        });
        if (expanded && node.children) {
          walk(node.children, depth + 1, node);
        }
      }
    };

    walk(this.rootNodes, 0, null);
    this.setItems(rows, true);

    if (prevId) {
      const nextIdx = rows.findIndex(r => r.node.id === prevId);
      if (nextIdx >= 0) {
        this.scrollToIndex(nextIdx);
      }
    }
  }

  private bindTreeKeys(): void {
    this.on('keypress', (ch: string, key: any) => {
      const current = this.selectedItem;
      if (!current) return;

      if (key?.name === 'right' || key?.name === 'l') {
        if (current.hasChildren && !current.expanded) {
          this.toggleNode(current.node);
        } else if (current.hasChildren && current.expanded) {
          this.scrollToIndex(this.selectedIndex + 1);
        }
        return;
      }

      if (key?.name === 'left' || key?.name === 'h') {
        if (current.hasChildren && current.expanded) {
          this.toggleNode(current.node);
        } else if (current.parent) {
          const parentIdx = this.items.findIndex(
            r => r.node === current.parent
          );
          if (parentIdx >= 0) {
            this.scrollToIndex(parentIdx);
          }
        }
        return;
      }

      if (ch === ' ' || key?.name === 'space') {
        if (current.hasChildren) {
          this.toggleNode(current.node);
        } else {
          this.emit('selectNode', current.node);
        }
      }
    });

    this.on('select', (row: FlatTreeRow) => {
      if (!row) return;
      if (row.hasChildren) {
        this.toggleNode(row.node);
      }
      this.emit('selectNode', row.node);
    });
  }

  private formatTreeRow(
    row: FlatTreeRow,
    state: { selected: boolean; focused: boolean; width: number }
  ): string {
    const theme = getScreenTheme(this.screen);
    const indent = '  '.repeat(row.depth);
    const twisty = row.hasChildren ? (row.expanded ? '▾ ' : '▸ ') : '  ';
    const icon = row.node.icon ? `${row.node.icon} ` : '';
    const badge = row.node.badge != null ? ` (${row.node.badge})` : '';

    const rawText = `${indent}${twisty}${icon}${row.node.label}`;
    const badgeCols = stringDisplayWidth(badge);
    const bodyBudget = Math.max(4, state.width - badgeCols);
    const { text: clippedBody, width: bodyCols } = sliceByDisplayWidth(
      rawText,
      bodyBudget
    );
    const pad = ' '.repeat(Math.max(0, state.width - bodyCols - badgeCols));

    const escBody = clippedBody
      .replace(/\{/g, '{open}')
      .replace(/\}/g, '{close}');
    const escBadge = badge.replace(/\{/g, '{open}').replace(/\}/g, '{close}');

    if (state.selected) {
      const bg = state.focused ? theme.selectionBg : theme.surfaceElevated;
      const fg = state.focused ? theme.selectionFg : theme.text;
      return `{${bg}-bg}{${fg}-fg}${escBody}${pad}${escBadge}{/${fg}-fg}{/${bg}-bg}`;
    }

    const styledBadge = escBadge
      ? `{${theme.textMuted}-fg}${escBadge}{/${theme.textMuted}-fg}`
      : '';
    return `${escBody}${pad}${styledBadge}`;
  }
}

export function treeview(options?: TreeViewOptions): TreeView {
  return new TreeView(options);
}
treeview.TreeView = TreeView;

export default treeview;
