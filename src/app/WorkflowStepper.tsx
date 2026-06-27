import { ChevronLeft } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import {
  getNextWorkflowStepIndex,
  workflowSteps,
  type WorkflowId
} from "./WorkflowNavigation";
import { workflowMap } from "./workflows/WorkflowMap";

export const WorkflowStepper = ({
  activeWorkflow,
  onActivate
}: {
  readonly activeWorkflow: WorkflowId;
  readonly onActivate: (workflowId: WorkflowId) => void;
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const menuSummaryRef = useRef<HTMLElement | null>(null);
  const stepRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const workflows = workflowMap.workflows;
  const activeIndex = Math.max(
    0,
    workflows.findIndex((workflow) => workflow.id === activeWorkflow)
  );
  const activeWorkflowDefinition = workflows[activeIndex] ?? workflows[0];
  const previousWorkflow = activeIndex > 0 ? workflows[activeIndex - 1] : null;

  const handleStepKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const nextIndex = getNextWorkflowStepIndex(index, event.key);
    if (nextIndex === index) {
      return;
    }

    event.preventDefault();
    const nextStep = workflowSteps[nextIndex];
    onActivate(nextStep.target);
    stepRefs.current[nextIndex]?.focus();
  };

  const activateWorkflowStep = (workflowId: WorkflowId) => {
    onActivate(workflowId);
    setMenuOpen(false);
    menuSummaryRef.current?.focus();
  };

  return (
    <nav
      aria-label="Handoff workflow"
      className="workflow-guide workflow-guide-compact workflow-command-bar workflow-stepper-stable"
    >
      <div className="workflow-guide-header">
        <section aria-label="Current step" className="workflow-current-stage">
          <div className="workflow-stage-title">
            <span className="eyebrow">
              Step {activeIndex + 1} of {workflows.length}
            </span>
            <h2>{activeWorkflowDefinition.panelLabel}</h2>
          </div>
          <p
            aria-label="Workflow stage"
            aria-live="polite"
            className="sr-only"
            role="status"
          >
            {activeWorkflowDefinition.panelLabel} workflow active.{" "}
            {activeWorkflowDefinition.screenQuestions.whereAmI}{" "}
            {activeWorkflowDefinition.screenQuestions.whatDoIClickNext}
          </p>
        </section>
        <div className="workflow-guide-actions">
          {previousWorkflow ? (
            <button
              aria-label={`Back to ${previousWorkflow.panelLabel}`}
              className="workflow-back-button"
              onClick={() => onActivate(previousWorkflow.id)}
              type="button"
            >
              <ChevronLeft size={16} />
              Back
            </button>
          ) : null}
          <details
            className="workflow-stage-menu"
            data-testid="workflow-stage-menu"
            open={menuOpen}
          >
            <summary
              onClick={(event) => {
                event.preventDefault();
                setMenuOpen((isOpen) => !isOpen);
              }}
              ref={menuSummaryRef}
            >
              Steps
            </summary>
            {menuOpen ? (
              <div className="workflow-stage-menu-list">
                {workflowSteps.map((step, index) => {
                  const isCurrent = step.target === activeWorkflow;
                  return (
                    <button
                      aria-current={isCurrent ? "step" : undefined}
                      aria-label={step.label}
                      className="workflow-menu-step"
                      id={`${step.id}-workflow-step`}
                      key={step.id}
                      onClick={() => activateWorkflowStep(step.target)}
                      onKeyDown={(event) => handleStepKeyDown(event, index)}
                      ref={(element) => {
                        stepRefs.current[index] = element;
                      }}
                      title={`${step.label}: ${step.description}`}
                      type="button"
                    >
                      <span className="setup-step-number">{index + 1}</span>
                      <span className="workflow-step-label">
                        <strong>{step.label}</strong>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </details>
        </div>
      </div>

      <ol aria-label="Workflow progress" className="workflow-progress">
        {workflowSteps.map((step, index) => (
          <li
            aria-current={index === activeIndex ? "step" : undefined}
            className={
              index === activeIndex
                ? "workflow-progress-segment workflow-progress-current"
                : index < activeIndex
                  ? "workflow-progress-segment workflow-progress-complete"
                  : "workflow-progress-segment"
            }
            key={step.id}
          >
            <span className="sr-only">
              Step {index + 1}: {step.label}
            </span>
          </li>
        ))}
      </ol>

      <details
        className="workflow-orientation-details"
        data-testid="workflow-orientation-details"
        open={detailsOpen}
      >
        <summary
          onClick={(event) => {
            event.preventDefault();
            setDetailsOpen((isOpen) => !isOpen);
          }}
        >
          Help for this step
        </summary>
        {detailsOpen ? (
          <dl>
            <div>
              <dt>Goal</dt>
              <dd>{activeWorkflowDefinition.description}</dd>
            </div>
            <div>
              <dt>Where you are</dt>
              <dd>{activeWorkflowDefinition.screenQuestions.whereAmI}</dd>
            </div>
            <div>
              <dt>Next</dt>
              <dd>{activeWorkflowDefinition.screenQuestions.whatDoIClickNext}</dd>
            </div>
            <div>
              <dt>How you got here</dt>
              <dd>{activeWorkflowDefinition.screenQuestions.howDidIGetHere}</dd>
            </div>
            <div>
              <dt>What this does</dt>
              <dd>{activeWorkflowDefinition.screenQuestions.whatDoesThisDo}</dd>
            </div>
          </dl>
        ) : null}
      </details>
    </nav>
  );
};
