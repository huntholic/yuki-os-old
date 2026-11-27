// YUKI taskbar — UNVERIFIED sketch for a Plasma panel. Uses tokens from Theme.qml (generated).
import QtQuick
import QtQuick.Layouts
import org.kde.plasma.core as PlasmaCore
import org.kde.taskmanager as TaskManager

Rectangle {
    id: bar
    height: Theme.layoutTaskbar
    radius: height / 2
    color: Theme.dark.glass
    border.color: Theme.dark.line2
    Accessible.role: Accessible.ToolBar
    Accessible.name: "Taskbar"

    RowLayout {
        anchors.fill: parent; anchors.margins: 6; spacing: 4
        YukiButton { icon: "yuki"; label: "Open Yuki Command (Ctrl K)"; onActivated: command.open() }
        SpaceChips { Layout.preferredWidth: implicitWidth }
        Item { Layout.fillWidth: true }
        Repeater {
            model: TaskManager.TasksModel { groupMode: TaskManager.TasksModel.GroupApplications }
            delegate: AppButton { appName: model.display; iconSource: model.decoration; running: model.IsActive !== undefined }
        }
        Item { Layout.fillWidth: true }
        Clock {}
    }
}
