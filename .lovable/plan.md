

## Plan: BackOffice Page Facelift

### Current State
The existing `DashboardBackOffice.tsx` has a centered layout with "Welcome to Backoffice" title, 3 large cards (Projects Status, Deadlines, Agent Activity), Quick Info stats, and Quick Access shortcuts. It already has tabs (Overview, Knowledge, Predictive) and uses recharts.

### Target State (from screenshot)
A professional dashboard with left-aligned header, 4 metric cards in a row, "Projects Requiring Attention" alert section, side-by-side charts (line chart + donut), and bottom row with Shortcuts + AI Agent Activity.

---

### Implementation Steps

#### 1. Restructure Header (BCKFCE02-04)
- Move breadcrumb to top-left: `Home > BackOffice`
- Left-align title "BackOffice" with subtitle "Monitor your AI projects, track progress, and manage risks"
- Add `+ Create Project` button on the right, navigating to `/projects/new`
- Responsive: stack on mobile

#### 2. Tabs Refinement (BCKFCE05-06)
- Keep existing 3 tabs (Overview, Knowledge, Predictive)
- Left-align tabs instead of centered
- Add `BarChart3` icon to Overview tab, `TrendingUp` icon to Predictive tab
- Remove max-width constraint on TabsList

#### 3. Metric Cards Row (BCKFCE07-11)
Replace "Quick Info" section with 4 top-level metric cards in a single row:

| Card | Data Source | Display |
|------|------------|---------|
| Total Projects | `projects.length` | Count + "All time" |
| Active Projects | `filter(status=active)` | Count + "+N vs last month" (compare `created_at` this month vs last) |
| Avg Progress | Compute from `project_stages` completed ratio | Percentage |
| At Risk | Projects past due or 0% progress near deadline | Count + red styling |

Each card: icon top-right, large number, subtitle, optional badge. Loading skeleton support.

#### 4. Projects Requiring Attention (BCKFCE12-17)
New section below metric cards:
- Header with `AlertTriangle` icon + title + red badge showing count
- List of at-risk projects (overdue or 0% progress with upcoming deadline)
- Each item: project name, thin progress bar, "Due DD/MM/YYYY", risk badge (High/Medium/Low)
- Empty state: "No projects at risk"
- Initially show up to 4-5 items

Risk criteria:
- **High**: past due date OR < 10% progress with < 30 days remaining
- **Medium**: < 30% progress with < 60 days remaining
- **Low**: otherwise flagged

#### 5. Charts Section (BCKFCE18-24)
Two cards side-by-side (2/3 + 1/3 ratio):

**Left - Project Trends & Predictions (Line Chart)**
- Replace existing bar chart with dual-line chart
- Line 1: "Started" projects per month (blue)
- Line 2: "Completed" projects per month (green)
- Data: group projects by `created_at` month for started; by status=completed + `updated_at` for completed
- Add dashed forecast line using simple linear projection for next 1-2 months
- X-axis: Oct-Mar (last 6 months), Y-axis: count

**Right - Status Distribution (Donut Chart)**
- Replace existing project status list with a donut/pie chart
- Colors: Active=green, Draft=gray, Completed=blue/purple
- Legend below chart

#### 6. Bottom Section (BCKFCE25-33)
Two cards side-by-side:

**Left - Shortcuts**
- Keep existing shortcuts (Marketing Agent, Knowledge Management, Admin Panel)
- Restyle as list items with icon + title + description (not centered cards)
- Admin Panel: conditionally shown based on `canAccessAdminPanel`

**Right - AI Agent Activity**
- Title: "AI Agent Activity" with subtitle "Recent actions by AI agents across projects"
- Query `agent_documents` table for recent activity (agent name, action, project, timestamp)
- Empty state with icon: "No recent agent activity - Activity will appear here as agents perform tasks"
- Limit: 10 most recent

#### 7. Loading & Error States (BCKFCE34-35)
- Skeleton placeholders for each section (metric cards, chart areas, lists)
- Error boundary with fallback UI
- Already using react-query for caching (staleTime can be set to 5min)

#### 8. Responsiveness (BCKFCE36)
- Metric cards: 4 cols desktop -> 2 cols tablet -> 1 col mobile
- Charts: side-by-side desktop -> stacked mobile
- Bottom section: side-by-side desktop -> stacked mobile

---

### Files to Modify
| File | Change |
|------|--------|
| `src/pages/DashboardBackOffice.tsx` | Complete rewrite of the Overview tab content with new layout |

### No Backend Changes Required
All data (projects, stages, status counts) is already available from `entityApi.projects.list()`. Risk calculation and trend grouping will be computed client-side from existing project data.

