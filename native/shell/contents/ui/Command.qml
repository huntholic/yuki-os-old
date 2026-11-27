// Yuki Command — UNVERIFIED. Same providers as shell-lab/src/core/command.js, fed by KRunner over D-Bus.
import QtQuick
import QtQuick.Controls
import org.kde.milou as Milou

Popup {
    id: cmd
    modal: true; focus: true
    width: Math.min(640, parent.width - 24)
    anchors.centerIn: parent
    background: Rectangle { color: Theme.dark.win; radius: Theme.radiusWindow; border.color: Theme.dark.line2 }
    contentItem: Column {
        spacing: 8
        TextField { id: q; width: parent.width; placeholderText: "Search apps, files, settings — or type maths"; Accessible.name: "Search" }
        Milou.ResultsView { width: parent.width; height: 360; queryString: q.text }
    }
    function open() { visible = true; q.forceActiveFocus() }
}
