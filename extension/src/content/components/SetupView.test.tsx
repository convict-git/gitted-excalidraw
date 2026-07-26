import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { SetupView } from "./SetupView";

describe("SetupView", () => {
  it("renders setup actions", () => {
    render(<SetupView onChooseExisting={jest.fn()} onStartNew={jest.fn()} />);

    expect(screen.getByText("gitted-excalidraw")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Choose an existing git folder" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Start a new git folder" })
    ).toBeInTheDocument();
  });

  it("calls handlers when buttons are clicked", async () => {
    const user = userEvent.setup();
    const onChooseExisting = jest.fn();
    const onStartNew = jest.fn();

    render(
      <SetupView onChooseExisting={onChooseExisting} onStartNew={onStartNew} />
    );

    await user.click(
      screen.getByRole("button", { name: "Choose an existing git folder" })
    );
    await user.click(
      screen.getByRole("button", { name: "Start a new git folder" })
    );

    expect(onChooseExisting).toHaveBeenCalledTimes(1);
    expect(onStartNew).toHaveBeenCalledTimes(1);
  });
});
